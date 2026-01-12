import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { PublicKey, SystemProgram } from "@solana/web3.js";
import { expect } from "chai";
import type { SubscriptionGating } from "../target/types/subscription_gating";

describe("subscription-gating", () => {
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.SubscriptionGating as Program<SubscriptionGating>;
  
  // Use the provider's wallet
  const userWallet = provider.wallet;
  let subscriptionPDA: PublicKey;
  let subscriptionBump: number;

  before(async () => {
    // Derive subscription PDA
    [subscriptionPDA, subscriptionBump] = PublicKey.findProgramAddressSync(
      [Buffer.from("subscription"), userWallet.publicKey.toBuffer()],
      program.programId
    );

    console.log("User wallet:", userWallet.publicKey.toString());
    console.log("Subscription PDA:", subscriptionPDA.toString());
  });

  describe("Initialize Subscription", () => {
    it("Creates a new subscription with correct parameters", async () => {
      const tier = 1;
      const durationDays = 30;

      const tx = await program.methods
        .initializeSubscription(tier, new anchor.BN(durationDays))
        .accountsPartial({
          subscription: subscriptionPDA,
          authority: userWallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .rpc();

      console.log("✅ Initialize subscription tx:", tx);

      const subscriptionAccount = await program.account.subscription.fetch(
        subscriptionPDA
      );

      expect(subscriptionAccount.authority.toString()).to.equal(
        userWallet.publicKey.toString()
      );
      expect(subscriptionAccount.tier).to.equal(tier);
      expect(subscriptionAccount.isActive).to.be.true;
      expect(subscriptionAccount.bump).to.equal(subscriptionBump);

      const currentTime = Math.floor(Date.now() / 1000);
      const expectedExpiry = currentTime + durationDays * 86400;
      const expiryDiff = Math.abs(
        subscriptionAccount.expiryTime.toNumber() - expectedExpiry
      );
      expect(expiryDiff).to.be.lessThan(10);
    });
  });

  describe("Renew Subscription", () => {
    it("Renews an active subscription successfully", async () => {
      const additionalDays = 15;

      const subscriptionBefore = await program.account.subscription.fetch(
        subscriptionPDA
      );
      const expiryBefore = subscriptionBefore.expiryTime.toNumber();

      const tx = await program.methods
        .renewSubscription(new anchor.BN(additionalDays))
        .accountsPartial({
          subscription: subscriptionPDA,
          authority: userWallet.publicKey,
        })
        .rpc();

      console.log("✅ Renew subscription tx:", tx);

      const subscriptionAfter = await program.account.subscription.fetch(
        subscriptionPDA
      );
      const expiryAfter = subscriptionAfter.expiryTime.toNumber();

      const expectedExtension = additionalDays * 86400;
      const actualExtension = expiryAfter - expiryBefore;
      
      expect(actualExtension).to.be.closeTo(expectedExtension, 10);
      expect(subscriptionAfter.isActive).to.be.true;
    });
  });

  describe("Upgrade Tier", () => {
    it("Successfully upgrades to higher tier", async () => {
      const newTier = 3;

      const tx = await program.methods
        .upgradeTier(newTier)
        .accountsPartial({
          subscription: subscriptionPDA,
          authority: userWallet.publicKey,
        })
        .rpc();

      console.log("✅ Upgrade tier tx:", tx);

      const subscription = await program.account.subscription.fetch(
        subscriptionPDA
      );

      expect(subscription.tier).to.equal(newTier);
    });

    it("Fails to downgrade tier", async () => {
      try {
        await program.methods
          .upgradeTier(1)
          .accountsPartial({
            subscription: subscriptionPDA,
            authority: userWallet.publicKey,
          })
          .rpc();

        expect.fail("Should have thrown an error");
      } catch (error) {
        expect(error.toString()).to.include("InvalidTierUpgrade");
      }
    });
  });

  describe("Verify Subscription", () => {
    it("Verifies active subscription is valid", async () => {
      const isValid = await program.methods
        .verifySubscription()
        .accountsPartial({
          subscription: subscriptionPDA,
          authority: userWallet.publicKey,
        })
        .view();

      expect(isValid).to.be.true;
      console.log("✅ Subscription is valid");
    });
  });

  describe("Cancel Subscription", () => {
    it("Cancels an active subscription", async () => {
      const tx = await program.methods
        .cancelSubscription()
        .accountsPartial({
          subscription: subscriptionPDA,
          authority: userWallet.publicKey,
        })
        .rpc();

      console.log("✅ Cancel subscription tx:", tx);

      const subscription = await program.account.subscription.fetch(
        subscriptionPDA
      );

      expect(subscription.isActive).to.be.false;
    });

    it("Verification fails for cancelled subscription", async () => {
      const isValid = await program.methods
        .verifySubscription()
        .accountsPartial({
          subscription: subscriptionPDA,
          authority: userWallet.publicKey,
        })
        .view();

      expect(isValid).to.be.false;
      console.log("✅ Cancelled subscription is invalid");
    });
  });
});
