package com.successhub.appdomain.service;

import com.successhub.appdomain.enums.LootBoxSource;
import com.successhub.appdomain.dto.gamification.BoxTypeDto;
import com.successhub.appdomain.dto.gamification.InventoryItemDto;
import com.successhub.appdomain.dto.gamification.LootBoxDto;
import com.successhub.appdomain.enums.LootBoxType;
import com.successhub.appdomain.entity.UserProfile;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Loot box lifecycle: grant, open, and inventory management.
 */
public interface LootBoxService {

    /**
     * Grants a pending loot box to the user, deriving the box type from the source.
     *
     * @param userId Keycloak subject ID
     * @param source earn trigger source
     * @return created loot box ID
     */
    UUID grantLootBox(String userId, LootBoxSource source);

    /**
     * Grants the one-time product-tour Welcome Gift
     * ({@code TITLE_NEWBIE}, {@code FRAME_BRONZE_CIRCUIT}, and {@code SURGE_TOKEN}).
     * Returns {@code null} when a prior sequential call already marked the gift as claimed.
     * Callers must serialize concurrent grants for the same user.
     *
     * @param userId Keycloak subject ID
     * @return created pending box ID, or {@code null} if already claimed
     */
    UUID grantWelcomeGift(String userId);

    /**
     * Returns the static catalog of selectable box types with their rarity odds.
     *
     * @return ordered list of box type definitions
     */
    List<BoxTypeDto> getBoxTypes();

    /**
     * Grants a pending loot box of an explicit type (manual / earn-simulation).
     *
     * @param userId  Keycloak subject ID
     * @param boxType box type to grant
     * @return the newly created pending box
     */
    LootBoxDto grantBox(String userId, LootBoxType boxType);

    /**
     * Adds {@code quantity} stacks of a catalog reward to the user's inventory.
     * Used by gated Dev tools; stacks merge with existing rows for the same definition.
     *
     * @param userId    Keycloak subject ID
     * @param rewardKey catalog {@code RewardDefinition.key}
     * @param quantity  positive stack count to add
     * @return updated inventory row for that reward
     * @throws jakarta.persistence.EntityNotFoundException when the key is unknown
     * @throws IllegalArgumentException when quantity is not positive
     */
    InventoryItemDto grantInventoryItem(String userId, String rewardKey, int quantity);

    /**
     * Toggles the equipped state of a cosmetic inventory item (TITLE or FRAME).
     * Equipping one item unequips any other equipped item of the same type.
     *
     * @param userId      Keycloak subject ID
     * @param inventoryId inventory row to toggle
     * @return the updated inventory item
     */
    InventoryItemDto toggleEquip(String userId, UUID inventoryId);

    /**
     * Opens a pending loot box and rolls rewards into inventory.
     *
     * @param userId Keycloak subject ID
     * @param lootBoxId box to open
     * @return opened box with contents
     */
    LootBoxDto openLootBox(String userId, UUID lootBoxId);

    /**
     * Lists pending loot boxes for the user.
     *
     * @param userId Keycloak subject ID
     * @return unopened boxes
     */
    List<LootBoxDto> getPendingLootBoxes(String userId);

    /**
     * Returns recently opened loot boxes with their rolled contents.
     *
     * @param userId Keycloak subject ID
     * @param limit  maximum number of opened boxes to return
     * @return opened boxes ordered by {@code openedAt} descending
     */
    List<LootBoxDto> getLootBoxHistory(String userId, int limit);

    /**
     * Returns the user's inventory stacks.
     *
     * @param userId Keycloak subject ID
     * @return inventory items
     */
    List<InventoryItemDto> getInventory(String userId);

    /**
     * Awards streak milestone loot when applicable.
     *
     * @param userId Keycloak subject ID
     * @param streak current streak after increment
     * @return loot box ID if granted, else {@code null}
     */
    UUID checkStreakMilestone(String userId, int streak);

    /**
     * Grants a WEEKLY_RESET Onyx Vault when the week ending on the Sunday of
     * {@code weekMonday}'s week has enough qualifying days and has not already been rewarded.
     *
     * @param userId     Keycloak subject ID
     * @param profile    profile (mutated with {@code lastWeeklyLootWeek} on grant)
     * @param weekMonday Monday of the week to evaluate
     * @return loot box ID if granted, else {@code null}
     */
    UUID checkWeeklyLoot(String userId, UserProfile profile, LocalDate weekMonday);
}
