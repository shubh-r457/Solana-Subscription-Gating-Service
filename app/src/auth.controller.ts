import {
  Controller,
  Post,
  Body,
  Get,
  Query,
  HttpCode,
  HttpStatus,
  UseGuards,
} from '@nestjs/common';
import { WalletAuthService } from './auth/wallet-auth.service';
import { WalletSignatureGuard } from './guards/wallet-signature.guard';

@Controller('auth')
export class AuthController {
  constructor(private readonly walletAuthService: WalletAuthService) {}

  @Get('challenge')
  async getChallenge(@Query('wallet') walletAddress: string) {
    if (!walletAddress) {
      return {
        error: 'Wallet address is required',
      };
    }

    // Validate wallet address format
    this.walletAuthService.validatePublicKey(walletAddress);

    // Generate challenge message
    const message = this.walletAuthService.generateChallengeMessage(walletAddress);

    return {
      message,
      walletAddress,
      instructions: 'Sign this message with your wallet to authenticate',
    };
  }

  @Post('verify')
  @HttpCode(HttpStatus.OK)
  async verifySignature(
    @Body('walletAddress') walletAddress: string,
    @Body('signature') signature: string,
    @Body('message') message: string,
  ) {
    const result = this.walletAuthService.verifySignature(
      message,
      signature,
      walletAddress,
    );

    if (!result.isValid) {
      return {
        success: false,
        message: 'Invalid signature',
      };
    }

    // Create auth token
    const token = this.walletAuthService.createAuthToken(walletAddress);

    return {
      success: true,
      message: 'Authentication successful',
      walletAddress: result.walletAddress,
      token,
    };
  }

  @Post('verify-challenge')
  @HttpCode(HttpStatus.OK)
  async verifyChallengeSignature(
    @Body('walletAddress') walletAddress: string,
    @Body('signature') signature: string,
    @Body('message') message: string,
  ) {
    const isValid = this.walletAuthService.verifyChallengeSignature(
      signature,
      walletAddress,
      message,
    );

    if (!isValid) {
      return {
        success: false,
        message: 'Invalid or expired challenge signature',
      };
    }

    const token = this.walletAuthService.createAuthToken(walletAddress);

    return {
      success: true,
      message: 'Challenge verified successfully',
      walletAddress,
      token,
    };
  }

  @Get('protected')
  @UseGuards(WalletSignatureGuard)
  async protectedRoute() {
    return {
      message: 'This is a signature-protected route',
      timestamp: new Date().toISOString(),
    };
  }
}
