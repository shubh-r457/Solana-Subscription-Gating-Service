import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RedisService } from '../redis/redis.service';
import { WalletAuthService } from '../auth/wallet-auth.service';

export const REQUIRED_TIER = 'required_tier';
export const RequireTier = (tier: number) => SetMetadata(REQUIRED_TIER, tier);

export const IS_PUBLIC = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC, true);

@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly redisService: RedisService,
    private readonly walletAuthService: WalletAuthService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // Check if route is marked as public
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest();
    
    // Extract wallet address from request
    const walletAddress = this.extractWalletAddress(request);
    
    if (!walletAddress) {
      throw new UnauthorizedException('Wallet address not provided');
    }

    // Validate wallet address format
    try {
      this.walletAuthService.validatePublicKey(walletAddress);
    } catch (error) {
      throw new UnauthorizedException('Invalid wallet address format');
    }

    // Check if subscription is valid
    const isValid = await this.redisService.isSubscriptionValid(walletAddress);
    
    if (!isValid) {
      throw new UnauthorizedException(
        'No active subscription found. Please subscribe to access this resource.',
      );
    }

    // Check if specific tier is required
    const requiredTier = this.reflector.getAllAndOverride<number>(
      REQUIRED_TIER,
      [context.getHandler(), context.getClass()],
    );

    if (requiredTier !== undefined) {
      const userTier = await this.redisService.getSubscriptionTier(walletAddress);
      
      if (userTier === null || userTier < requiredTier) {
        throw new UnauthorizedException(
          `This resource requires tier ${requiredTier} subscription. Your tier: ${userTier ?? 'none'}`,
        );
      }
    }

    // Attach subscription data to request for use in controllers
    const subscription = await this.redisService.getSubscription(walletAddress);
    request.subscription = subscription;
    request.walletAddress = walletAddress;

    return true;
  }

  /**
   * Extract wallet address from request
   * Supports multiple sources: header, query param, or body
   */
  private extractWalletAddress(request: any): string | null {
    // Try to get from Authorization header (e.g., "Bearer <wallet-address>")
    const authHeader = request.headers['authorization'];
    if (authHeader) {
      const parts = authHeader.split(' ');
      if (parts.length === 2 && parts[0] === 'Bearer') {
        return parts[1];
      }
    }

    // Try to get from custom header
    const walletHeader = request.headers['x-wallet-address'];
    if (walletHeader) {
      return walletHeader;
    }

    // Try to get from query parameter
    if (request.query && request.query.wallet) {
      return request.query.wallet;
    }

    // Try to get from body
    if (request.body && request.body.walletAddress) {
      return request.body.walletAddress;
    }

    return null;
  }
}
