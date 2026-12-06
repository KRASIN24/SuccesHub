package com.successhub.appdomain.repository;

import com.successhub.appdomain.entity.UserInventory;
import com.successhub.appdomain.enums.RewardType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.*;

/**
 * User-owned inventory items from loot rewards.
 */
public interface UserInventoryRepository extends JpaRepository<UserInventory, UUID> {

    /**
     * Returns all inventory rows for a user in stable id order
     * (avoids Collection UI reshuffling after equip refreshes).
     *
     * @param userId Keycloak subject ID
     * @return inventory items ordered by id ascending
     */
    List<UserInventory> findByUserIdOrderByIdAsc(String userId);

    /**
     * Finds an inventory stack for a specific reward type.
     *
     * @param userId              Keycloak subject ID
     * @param rewardDefinitionId  reward definition ID
     * @return matching stack if present
     */
    Optional<UserInventory> findByUserIdAndRewardDefinitionId(String userId, UUID rewardDefinitionId);

    /**
     * Deletes inventory for a user (account deletion cascade).
     *
     * @param userId Keycloak subject ID
     */
    void deleteByUserId(String userId);

    @Query("""
        select i.rewardDefinition.id
        from UserInventory i
        where i.userId = :userId
          and i.rewardDefinition.type in :types
        """)
    Set<UUID> findOwnedRewardIdsByTypes(@Param("userId") String userId,
                                        @Param("types") Collection<RewardType> types);
}
