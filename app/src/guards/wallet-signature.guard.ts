import {
  Injectable,
  CanActivate,
  ExecutionContext,
  UnauthorizedException,
  Logger,
} from '@nestjs/common';
import { WalletAuthService } from '../auth/wallet-auth.service';

/**
 * Guard to verify wallet signature for authentication
 * This should be used on routes that require signature verification
 */
@Injectable()
export class WalletSignatureGuard implements CanActivate {
  private readonly logger = new Logger(WalletSignatureGuard.name);

  constructor(private readonly walletAuthService: WalletAuthService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();

    // Extract signature, message, and wallet address from request
    const signature = this.extractSignature(request);
    const message = this.extractMessage(request);
    const walletAddress = this.extractWalletAddress(request);

    if (!signature || !message || !walletAddress) {
      throw new UnauthorizedException(
        'Missing authentication credentials: signature, message, or wallet address',
      );
    }

    // Verify the signature
    try {
      const isAuthenticated = await this.walletAuthService.authenticateWallet(
        walletAddress,
        signature,
        message,
      );

      if (!isAuthenticated) {
        throw new UnauthorizedException('Invalid wallet signature');
      }

      // Attach wallet address to request for use in controllers
      request.walletAddress = walletAddress;
      request.authenticatedWallet = walletAddress;

      return true;
    } catch (error) {
      this.logger.error('Wallet signature verification failed:', error);
      throw new UnauthorizedException('Wallet authentication failed');
    }
  }

  private extractSignature(request: any): string | null {
    return (
      request.headers['x-wallet-signature'] ||
      request.body?.signature ||
      request.query?.signature ||
      null
    );
  }

  private extractMessage(request: any): string | null {
    return (
      request.headers['x-signature-message'] ||
      request.body?.message ||
      request.query?.message ||
      null
    );
  }

  private extractWalletAddress(request: any): string | null {
    const authHeader = request.headers['authorization'];
    if (authHeader) {
      const parts = authHeader.split(' ');
      if (parts.length === 2 && parts[0] === 'Bearer') {
        return parts[1];
      }
    }

    return (
      request.headers['x-wallet-address'] ||
      request.body?.walletAddress ||
      request.query?.wallet ||
      null
    );
  }
}
