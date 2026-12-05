package com.successhub.appdomain.service.impl;

import com.successhub.appdomain.enums.TaskStatus;
import com.successhub.appdomain.enums.LootBoxSource;
import com.successhub.appdomain.enums.StreakTier;
import com.successhub.appdomain.dto.AchievementDto;
import com.successhub.appdomain.dto.gamification.CloseDayResultDto;
import com.successhub.appdomain.dto.gamification.DailyStatusDto;
import com.successhub.appdomain.dto.gamification.ForecastDto;
import com.successhub.appdomain.entity.Task;
import com.successhub.appdomain.entity.UserProfile;
import com.successhub.appdomain.repository.StreakDayOverrideRepository;
import com.successhub.appdomain.repository.TaskRepository;
import com.successhub.appdomain.repository.UserProfileRepository;
import com.successhub.appdomain.service.AchievementEvaluator;
import com.successhub.appdomain.service.DailyRitualService;
import com.successhub.appdomain.service.LootBoxService;
import com.successhub.appdomain.service.StreakService;
import com.successhub.appdomain.service.UserProfileService;
import com.successhub.appdomain.service.gamification.GamificationTimeUtil;
import com.successhub.appdomain.config.GamificationProperties;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class DailyRitualServiceImpl implements DailyRitualService {

    private final UserProfileService userProfileService;
    private final UserProfileRepository profileRepository;
    private final TaskRepository taskRepository;
    private final StreakDayOverrideRepository overrideRepository;
    private final StreakService streakService;
    private final LootBoxService lootBoxService;
    private final AchievementEvaluator achievementEvaluator;
    private final GamificationProperties properties;
    private final GamificationTimeUtil timeUtil;
    private final TaskMapper taskMapper;

    @Override
    @Transactional
    public CloseDayResultDto closePendingDays(String userId) {
        return closePendingDaysInternal(userId, false);
    }

    @Override
    @Transactional
    public CloseDayResultDto celebrateDay(String userId) {
        return closePendingDaysInternal(userId, true);
    }

    private CloseDayResultDto closePendingDaysInternal(String userId, boolean acknowledgeCelebrate) {
        UserProfile profile = userProfileService.requireProfile(userId);
        userProfileService.resetDailyCountersIfNeeded(profile, timeUtil.today());

        int streakBefore = profile.getCurrentStreak();
        List<UUID> lootBoxes = new ArrayList<>();
        List<AchievementDto> achievements = new ArrayList<>();

        LocalDate today = timeUtil.today();
        LocalDate yesterday = today.minusDays(1);
        LocalDate firstPending = profile.getLastProcessedDay() == null
                ? yesterday
                : profile.getLastProcessedDay().plusDays(1);

        boolean alreadyClosed = firstPending.isAfter(yesterday);
        if (!alreadyClosed) {
            processPendingDays(userId, profile, firstPending, today, lootBoxes);
            achievements.addAll(unlockAchievements(userId, profile, today, lootBoxes));
        }

        if (acknowledgeCelebrate) {
            profile.setLastCelebratedDay(today);
        }
        profileRepository.save(profile);

        return new CloseDayResultDto(
                streakBefore,
                profile.getCurrentStreak(),
                tierName(profile),
                achievements,
                lootBoxes,
                alreadyClosed);
    }

    private void processPendingDays(
            String userId, UserProfile profile, LocalDate firstPending, LocalDate today, List<UUID> lootBoxes) {
        LocalDate yesterday = today.minusDays(1);
        for (LocalDate day = firstPending; !day.isAfter(yesterday); day = day.plusDays(1)) {
            processDay(userId, profile, day, today, lootBoxes);
        }
    }

    private void processDay(
            String userId, UserProfile profile, LocalDate day, LocalDate today, List<UUID> lootBoxes) {
        boolean qualifying = isQualifyingDay(userId, day)
                || (day.equals(today.minusDays(1)) && isGraceActive(userId, today));

        streakService.applyDayOutcome(profile, day, qualifying);
        addIfPresent(lootBoxes, lootBoxService.checkStreakMilestone(userId, profile.getCurrentStreak()));

        if (day.getDayOfWeek() == DayOfWeek.SUNDAY) {
            addIfPresent(lootBoxes,
                    lootBoxService.checkWeeklyLoot(userId, profile, timeUtil.mondayOfWeek(day)));
        }
        profile.setLastProcessedDay(day);
    }

    private List<AchievementDto> unlockAchievements(
            String userId, UserProfile profile, LocalDate today, List<UUID> lootBoxes) {
        long tasksToday = taskRepository.countCompletedInRange(
                userId, timeUtil.startOfDay(today), timeUtil.endOfDay(today));
        List<AchievementDto> unlocked = achievementEvaluator.evaluateAndUnlock(userId, profile, tasksToday);
        for (int i = 0; i < unlocked.size(); i++) {
            lootBoxes.add(lootBoxService.grantLootBox(userId, LootBoxSource.ACHIEVEMENT));
        }
        return unlocked;
    }

    private static void addIfPresent(List<UUID> target, UUID value) {
        if (value != null) {
            target.add(value);
        }
    }

    @Override
    @Transactional
    public boolean unsealToday(String userId) {
        UserProfile profile = userProfileService.requireProfile(userId);
        LocalDate today = timeUtil.today();
        if (today.equals(profile.getLastCelebratedDay())) {
            profile.setLastCelebratedDay(null);
            profileRepository.save(profile);
            return true;
        }
        return false;
    }

    @Override
    @Transactional
    public DailyStatusDto getDailyStatus(String userId) {
        closePendingDaysInternal(userId, false);
        UserProfile profile = userProfileService.requireProfile(userId);
        LocalDate today = timeUtil.today();

        List<Task> scheduled = taskRepository.findByUserIdAndScheduledDateAndStatusOrderByCreatedAtDesc(
                userId, today, TaskStatus.TODO);
        List<Task> weekly = taskRepository.findByUserIdAndWeeklyChallengeTrueAndWeeklyChallengeWeek(
                userId, timeUtil.mondayOfWeek(today));

        long completedToday = taskRepository.countCompletedInRange(
                userId, timeUtil.startOfDay(today), timeUtil.endOfDay(today));
        int remaining = Math.max(0, properties.getDailyXpCap() - profile.getDailyXpEarned());
        boolean qualifying = completedToday >= properties.getMinTasksForQualifyingDay();
        boolean daySealed = qualifying && today.equals(profile.getLastCelebratedDay());
        boolean pendingCelebrations = qualifying && !daySealed;

        return new DailyStatusDto(
                scheduled.size(),
                profile.getDailyXpEarned(),
                remaining,
                profile.getCurrentStreak(),
                tierName(profile),
                profile.getStreakShields(),
                pendingCelebrations,
                daySealed,
                weekly.stream().map(taskMapper::toDto).toList(),
                scheduled.stream().map(taskMapper::toDto).toList()
        );
    }

    @Override
    @Transactional(readOnly = true)
    public ForecastDto getForecast(String userId) {
        UserProfile profile = userProfileService.requireProfile(userId);
        int nextMilestone = nextMilestone(profile.getCurrentStreak());
        double nextRate = properties.streakMultiplierRate(nextMilestone);
        return new ForecastDto(
                nextMilestone,
                nextRate,
                properties.getWeeklyChallengeMinDifficulty(),
                properties.getWeeklyChallengeCount(),
                profile.getStreakShields()
        );
    }

    private static int nextMilestone(int streak) {
        if (streak < 7) {
            return 7;
        }
        if (streak < 30) {
            return 30;
        }
        return 100;
    }

    private boolean isQualifyingDay(String userId, LocalDate day) {
        // A day manually protected with a streak shield counts as qualifying.
        if (overrideRepository.existsByUserIdAndDay(userId, day)) {
            return true;
        }
        long count = taskRepository.countCompletedInRange(
                userId, timeUtil.startOfDay(day), timeUtil.endOfDay(day));
        return count >= properties.getMinTasksForQualifyingDay();
    }

    private boolean isGraceActive(String userId, LocalDate today) {
        LocalTime now = LocalTime.now(timeUtil.zone());
        if (now.getHour() >= properties.getGraceHourLocal()) {
            return false;
        }
        long todayCount = taskRepository.countCompletedInRange(
                userId, timeUtil.startOfDay(today), timeUtil.endOfDay(today));
        return todayCount >= properties.getMinTasksForQualifyingDay();
    }

    private String tierName(UserProfile profile) {
        return profile.getStreakTier() != null ? profile.getStreakTier().name() : StreakTier.NONE.name();
    }
}
