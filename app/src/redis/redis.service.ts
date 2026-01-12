import { Injectable, Inject } from '@nestjs/common';
import Redis from 'ioredis';
import { REDIS_CLIENT } from './redis.module';

export interface SubscriptionData {
  authority: string;
  tier: number;
  startTime: number;
  expiryTime: number;
  isActive: boolean;
}

@Injectable()
export class RedisService {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  /**
   * Store subscription data in Redis with expiry
   */
  async setSubscription(
    walletAddress: string,
    subscription: SubscriptionData,
  ): Promise<void> {
    const key = this.getSubscriptionKey(walletAddress);
    const ttl = subscription.expiryTime - Math.floor(Date.now() / 1000);

    // Store as hash for efficient field access
    await this.redis.hset(key, {
      authority: subscription.authority,
      tier: subscription.tier.toString(),
      startTime: subscription.startTime.toString(),
      expiryTime: subscription.expiryTime.toString(),
      isActive: subscription.isActive ? '1' : '0',
    });

    // Set expiry to automatically clean up expired subscriptions
    if (ttl > 0) {
      await this.redis.expire(key, ttl);
    }
  }

  /**
   * Get subscription data from Redis
   */
  async getSubscription(walletAddress: string): Promise<SubscriptionData | null> {
    const key = this.getSubscriptionKey(walletAddress);
    const data = await this.redis.hgetall(key);

    if (!data || Object.keys(data).length === 0) {
      return null;
    }

    return {
      authority: data.authority,
      tier: parseInt(data.tier, 10),
      startTime: parseInt(data.startTime, 10),
      expiryTime: parseInt(data.expiryTime, 10),
      isActive: data.isActive === '1',
    };
  }

  /**
   * Check if subscription is valid (active and not expired)
   */
  async isSubscriptionValid(walletAddress: string): Promise<boolean> {
    const subscription = await this.getSubscription(walletAddress);
    
    if (!subscription || !subscription.isActive) {
      return false;
    }

    const now = Math.floor(Date.now() / 1000);
    return subscription.expiryTime > now;
  }

  /**
   * Delete subscription from cache
   */
  async deleteSubscription(walletAddress: string): Promise<void> {
    const key = this.getSubscriptionKey(walletAddress);
    await this.redis.del(key);
  }

  /**
   * Update subscription tier
   */
  async updateSubscriptionTier(
    walletAddress: string,
    newTier: number,
  ): Promise<void> {
    const key = this.getSubscriptionKey(walletAddress);
    await this.redis.hset(key, 'tier', newTier.toString());
  }

  /**
   * Deactivate subscription
   */
  async deactivateSubscription(walletAddress: string): Promise<void> {
    const key = this.getSubscriptionKey(walletAddress);
    await this.redis.hset(key, 'isActive', '0');
  }

  /**
   * Get all active subscriptions (for admin purposes)
   */
  async getAllActiveSubscriptions(): Promise<string[]> {
    const pattern = this.getSubscriptionKey('*');
    const keys = await this.redis.keys(pattern);
    
    return keys.map(key => key.replace('subscription:', ''));
  }

  /**
   * Get subscription tier
   */
  async getSubscriptionTier(walletAddress: string): Promise<number | null> {
    const key = this.getSubscriptionKey(walletAddress);
    const tier = await this.redis.hget(key, 'tier');
    
    return tier ? parseInt(tier, 10) : null;
  }

  private getSubscriptionKey(walletAddress: string): string {
    return `subscription:${walletAddress}`;
  }
}
