import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { RedisService } from './redis/redis.service';
import { SolanaEventProcessor } from './workers/solana-event-processor.service';
import { SubscriptionGuard, RequireTier, Public } from './guards/subscription.guard';

@Controller('subscription')
export class SubscriptionController {
  constructor(
    private readonly redisService: RedisService,
    private readonly eventProcessor: SolanaEventProcessor,
  ) {}

  @Get('status')
  @Public()
  async getStatus(@Body('walletAddress') walletAddress: string) {
    const subscription = await this.redisService.getSubscription(walletAddress);
    const isValid = await this.redisService.isSubscriptionValid(walletAddress);

    return {
      subscription,
      isValid,
      currentTime: Math.floor(Date.now() / 1000),
    };
  }

  @Post('sync')
  @Public()
  @HttpCode(HttpStatus.OK)
  async syncSubscription(@Body('walletAddress') walletAddress: string) {
    await this.eventProcessor.syncSubscription(walletAddress);
    
    return {
      message: 'Subscription synced successfully',
      walletAddress,
    };
  }

  @Get('protected')
  @UseGuards(SubscriptionGuard)
  async protectedRoute(@Request() req) {
    return {
      message: 'You have access to this protected resource!',
      walletAddress: req.walletAddress,
      subscription: req.subscription,
    };
  }

  @Get('tier-2-only')
  @UseGuards(SubscriptionGuard)
  @RequireTier(2)
  async tier2Route(@Request() req) {
    return {
      message: 'This is a Tier 2 exclusive resource',
      walletAddress: req.walletAddress,
      tier: req.subscription.tier,
    };
  }

  @Get('tier-3-only')
  @UseGuards(SubscriptionGuard)
  @RequireTier(3)
  async tier3Route(@Request() req) {
    return {
      message: 'This is a Tier 3 premium resource',
      walletAddress: req.walletAddress,
      tier: req.subscription.tier,
    };
  }

  @Get('my-subscription')
  @UseGuards(SubscriptionGuard)
  async getMySubscription(@Request() req) {
    const subscription = await this.redisService.getSubscription(req.walletAddress);
    
    return {
      subscription,
      daysRemaining: Math.max(
        0,
        Math.floor((subscription.expiryTime - Date.now() / 1000) / 86400)
      ),
    };
  }
}
