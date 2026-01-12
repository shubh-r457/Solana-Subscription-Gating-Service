import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import * as nacl from 'tweetnacl';
import { PublicKey } from '@solana/web3.js';
import * as bs58 from 'bs58';

export interface SignatureVerificationResult {
  isValid: boolean;
  walletAddress: string;
}

@Injectable()
export class WalletAuthService {
  private readonly logger = new Logger(WalletAuthService.name);

  /**
   * Verify a wallet signature for authentication
   * @param message - The original message that was signed
   * @param signature - The signature in base58 format
   * @param publicKey - The public key (wallet address) in base58 format
   */
  verifySignature(
    message: string,
    signature: string,
    publicKey: string,
  ): SignatureVerificationResult {
    try {
      // Decode the signature from base58
      const signatureBytes = bs58.decode(signature);
      
      // Decode the public key from base58
      const publicKeyBytes = bs58.decode(publicKey);

      // Verify the public key is valid
      this.validatePublicKey(publicKey);

      // Convert message to Uint8Array
      const messageBytes = new TextEncoder().encode(message);

      // Verify the signature
      const isValid = nacl.sign.detached.verify(
        messageBytes,
        signatureBytes,
        publicKeyBytes,
      );

      if (!isValid) {
        this.logger.warn(`Invalid signature for wallet: ${publicKey}`);
      }

      return {
        isValid,
        walletAddress: publicKey,
      };
    } catch (error) {
      this.logger.error('Error verifying signature:', error);
      return {
        isValid: false,
        walletAddress: publicKey,
      };
    }
  }

  /**
   * Validate that a public key is a valid Solana address
   */
  validatePublicKey(publicKey: string): void {
    try {
      new PublicKey(publicKey);
    } catch (error) {
      throw new UnauthorizedException('Invalid wallet address format');
    }
  }

  /**
   * Generate a challenge message for the wallet to sign
   * This should be used in a login flow
   */
  generateChallengeMessage(walletAddress: string, nonce?: string): string {
    const timestamp = Date.now();
    const randomNonce = nonce || this.generateNonce();
    
    return `Sign this message to authenticate with your wallet.\n\nWallet: ${walletAddress}\nNonce: ${randomNonce}\nTimestamp: ${timestamp}`;
  }

  /**
   * Verify a signed challenge message
   * @param signature - The signature of the challenge message
   * @param walletAddress - The wallet address claiming to sign
   * @param expectedMessage - The original challenge message
   * @param maxAgeMs - Maximum age of the message in milliseconds (default: 5 minutes)
   */
  verifyChallengeSignature(
    signature: string,
    walletAddress: string,
    expectedMessage: string,
    maxAgeMs: number = 5 * 60 * 1000,
  ): boolean {
    // Verify signature
    const result = this.verifySignature(expectedMessage, signature, walletAddress);
    
    if (!result.isValid) {
      return false;
    }

    // Extract timestamp from message and verify it's recent
    const timestampMatch = expectedMessage.match(/Timestamp: (\d+)/);
    if (timestampMatch) {
      const messageTimestamp = parseInt(timestampMatch[1], 10);
      const now = Date.now();
      
      if (now - messageTimestamp > maxAgeMs) {
        this.logger.warn(`Challenge message expired for wallet: ${walletAddress}`);
        return false;
      }
    }

    // Verify wallet address matches
    if (!expectedMessage.includes(walletAddress)) {
      this.logger.warn(`Wallet address mismatch in challenge`);
      return false;
    }

    return true;
  }

  /**
   * Generate a random nonce for challenge messages
   */
  private generateNonce(): string {
    const bytes = nacl.randomBytes(32);
    return bs58.encode(bytes);
  }

  /**
   * Create a JWT-like token payload after successful authentication
   * Note: You might want to use actual JWT library for production
   */
  createAuthToken(walletAddress: string): any {
    return {
      walletAddress,
      issuedAt: Date.now(),
      expiresAt: Date.now() + 24 * 60 * 60 * 1000, // 24 hours
    };
  }

  /**
   * Verify wallet ownership by checking signature
   * This is a complete authentication flow helper
   */
  async authenticateWallet(
    walletAddress: string,
    signature: string,
    message: string,
  ): Promise<boolean> {
    try {
      // Validate the public key format
      this.validatePublicKey(walletAddress);

      // Verify the signature
      const result = this.verifySignature(message, signature, walletAddress);

      if (!result.isValid) {
        throw new UnauthorizedException('Invalid signature');
      }

      if (result.walletAddress !== walletAddress) {
        throw new UnauthorizedException('Wallet address mismatch');
      }

      this.logger.log(`Successfully authenticated wallet: ${walletAddress}`);
      return true;
    } catch (error) {
      this.logger.error(`Authentication failed for ${walletAddress}:`, error);
      throw new UnauthorizedException('Wallet authentication failed');
    }
  }
}
