import * as anchor from "@coral-xyz/anchor";
import { Program } from "@coral-xyz/anchor";
import { PublicKey, Keypair, SystemProgram } from "@solana/web3.js";
import { expect } from "chai";

describe("subscription-gating", () => {
  // Configure the client to use the local cluster
  const provider = anchor.AnchorProvider.env();
  anchor.setProvider(provider);

  const program = anchor.workspace.SubscriptionGating as Program;
  
  let userWallet: Keypair;
  let subscriptionPDA: PublicKey;
  let subscriptionBump: number;

  before(async () => {
    // Create a new user wallet for testing
    userWallet = Keypair.generate();

    // Airdrop SOL to user wallet
    const airdropSignature = await provider.connection.requestAirdrop(
      userWallet.publicKey,
      2 * anchor.web3.LAMPORTS_PER_SOL
    );
    
    await provider.connection.confirmTransaction(airdropSignature);

    // Derive subscription PDA
    [subscriptionPDA, subscriptionBump] = PublicKey.findProgramAddressSync(
      [Buffer.from("subscription"), userWallet.publicKey.toBuffer()],
      program.programId
    );
  });

  describe("Initialize Subscription", () => {
    it("Creates a new subscription with correct parameters", async () => {
      const tier = 1;
      const durationDays = 30;

      const tx = await program.methods
        .initializeSubscription(tier, new anchor.BN(durationDays))
        .accounts({
          subscription: subscriptionPDA,
          authority: userWallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .signers([userWallet])
        .rpc();

      console.log("Initialize subscription transaction signature:", tx);

      // Fetch the subscription account
      const subscriptionAccount = await program.account.subscription.fetch(
        subscriptionPDA
      );

      // Verify subscription data
      expect(subscriptionAccount.authority.toString()).to.equal(
        userWallet.publicKey.toString()
      );
      expect(subscriptionAccount.tier).to.equal(tier);
      expect(subscriptionAccount.isActive).to.be.true;
      expect(subscriptionAccount.bump).to.equal(subscriptionBump);

      // Verify expiry time is approximately 30 days from now
      const currentTime = Math.floor(Date.now() / 1000);
      const expectedExpiry = currentTime + durationDays * 86400;
      const expiryDiff = Math.abs(
        subscriptionAccount.expiryTime.toNumber() - expectedExpiry
      );
      expect(expiryDiff).to.be.lessThan(10); // Allow 10 seconds tolerance
    });

    it("Fails to create duplicate subscription", async () => {
      const tier = 2;
      const durationDays = 60;

      try {
        await program.methods
          .initializeSubscription(tier, new anchor.BN(durationDays))
          .accounts({
            subscription: subscriptionPDA,
            authority: userWallet.publicKey,
            systemProgram: SystemProgram.programId,
          })
          .signers([userWallet])
          .rpc();

        expect.fail("Should have thrown an error");
      } catch (error) {
        expect(error).to.exist;
      }
    });
  });

  describe("Renew Subscription", () => {
    it("Renews an active subscription successfully", async () => {
      const additionalDays = 15;

      // Fetch current expiry
      const subscriptionBefore = await program.account.subscription.fetch(
        subscriptionPDA
      );
      const expiryBefore = subscriptionBefore.expiryTime.toNumber();

      const tx = await program.methods
        .renewSubscription(new anchor.BN(additionalDays))
        .accounts({
          subscription: subscriptionPDA,
          authority: userWallet.publicKey,
        })
        .signers([userWallet])
        .rpc();

      console.log("Renew subscription transaction signature:", tx);

      // Fetch updated subscription
      const subscriptionAfter = await program.account.subscription.fetch(
        subscriptionPDA
      );
      const expiryAfter = subscriptionAfter.expiryTime.toNumber();

      // Verify expiry was extended
      const expectedExtension = additionalDays * 86400;
      const actualExtension = expiryAfter - expiryBefore;
      
      expect(actualExtension).to.be.closeTo(expectedExtension, 10);
      expect(subscriptionAfter.isActive).to.be.true;
    });

    it("Fails to renew with unauthorized signer", async () => {
      const unauthorizedWallet = Keypair.generate();
      
      // Airdrop to unauthorized wallet
      const airdropSig = await provider.connection.requestAirdrop(
        unauthorizedWallet.publicKey,
        anchor.web3.LAMPORTS_PER_SOL
      );
      await provider.connection.confirmTransaction(airdropSig);

      try {
        await program.methods
          .renewSubscription(new anchor.BN(10))
          .accounts({
            subscription: subscriptionPDA,
            authority: userWallet.publicKey,
          })
          .signers([unauthorizedWallet])
          .rpc();

        expect.fail("Should have thrown an error");
      } catch (error) {
        expect(error).to.exist;
      }
    });
  });

  describe("Subscription Expiry", () => {
    let expiredUserWallet: Keypair;
    let expiredSubscriptionPDA: PublicKey;

    it("Creates a subscription that expires immediately", async () => {
      expiredUserWallet = Keypair.generate();
      
      const airdropSig = await provider.connection.requestAirdrop(
        expiredUserWallet.publicKey,
        anchor.web3.LAMPORTS_PER_SOL
      );
      await provider.connection.confirmTransaction(airdropSig);

      [expiredSubscriptionPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from("subscription"), expiredUserWallet.publicKey.toBuffer()],
        program.programId
      );

      // Create subscription with 0 days duration (expires immediately)
      await program.methods
        .initializeSubscription(1, new anchor.BN(0))
        .accounts({
          subscription: expiredSubscriptionPDA,
          authority: expiredUserWallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .signers([expiredUserWallet])
        .rpc();

      // Wait a moment to ensure expiry
      await new Promise((resolve) => setTimeout(resolve, 2000));

      // Verify subscription
      const isValid = await program.methods
        .verifySubscription()
        .accounts({
          subscription: expiredSubscriptionPDA,
          authority: expiredUserWallet.publicKey,
        })
        .view();

      expect(isValid).to.be.false;
    });

    it("Renews expired subscription from current time", async () => {
      const renewalDays = 30;
      const currentTime = Math.floor(Date.now() / 1000);

      await program.methods
        .renewSubscription(new anchor.BN(renewalDays))
        .accounts({
          subscription: expiredSubscriptionPDA,
          authority: expiredUserWallet.publicKey,
        })
        .signers([expiredUserWallet])
        .rpc();

      const subscription = await program.account.subscription.fetch(
        expiredSubscriptionPDA
      );

      const expectedExpiry = currentTime + renewalDays * 86400;
      const expiryDiff = Math.abs(
        subscription.expiryTime.toNumber() - expectedExpiry
      );
      
      expect(expiryDiff).to.be.lessThan(10);
      expect(subscription.isActive).to.be.true;
    });
  });

  describe("Cancel Subscription", () => {
    it("Cancels an active subscription", async () => {
      const tx = await program.methods
        .cancelSubscription()
        .accounts({
          subscription: subscriptionPDA,
          authority: userWallet.publicKey,
        })
        .signers([userWallet])
        .rpc();

      console.log("Cancel subscription transaction signature:", tx);

      const subscription = await program.account.subscription.fetch(
        subscriptionPDA
      );

      expect(subscription.isActive).to.be.false;
    });

    it("Verification fails for cancelled subscription", async () => {
      const isValid = await program.methods
        .verifySubscription()
        .accounts({
          subscription: subscriptionPDA,
          authority: userWallet.publicKey,
        })
        .view();

      expect(isValid).to.be.false;
    });
  });

  describe("Upgrade Tier", () => {
    let tierUserWallet: Keypair;
    let tierSubscriptionPDA: PublicKey;

    before(async () => {
      tierUserWallet = Keypair.generate();
      
      const airdropSig = await provider.connection.requestAirdrop(
        tierUserWallet.publicKey,
        anchor.web3.LAMPORTS_PER_SOL
      );
      await provider.connection.confirmTransaction(airdropSig);

      [tierSubscriptionPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from("subscription"), tierUserWallet.publicKey.toBuffer()],
        program.programId
      );

      // Create tier 1 subscription
      await program.methods
        .initializeSubscription(1, new anchor.BN(30))
        .accounts({
          subscription: tierSubscriptionPDA,
          authority: tierUserWallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .signers([tierUserWallet])
        .rpc();
    });

    it("Successfully upgrades to higher tier", async () => {
      const newTier = 3;

      const tx = await program.methods
        .upgradeTier(newTier)
        .accounts({
          subscription: tierSubscriptionPDA,
          authority: tierUserWallet.publicKey,
        })
        .signers([tierUserWallet])
        .rpc();

      console.log("Upgrade tier transaction signature:", tx);

      const subscription = await program.account.subscription.fetch(
        tierSubscriptionPDA
      );

      expect(subscription.tier).to.equal(newTier);
    });

    it("Fails to downgrade tier", async () => {
      try {
        await program.methods
          .upgradeTier(1)
          .accounts({
            subscription: tierSubscriptionPDA,
            authority: tierUserWallet.publicKey,
          })
          .signers([tierUserWallet])
          .rpc();

        expect.fail("Should have thrown an error");
      } catch (error) {
        expect(error.toString()).to.include("InvalidTierUpgrade");
      }
    });
  });

  describe("Event Emissions", () => {
    it("Emits SubscriptionCreated event", async () => {
      const eventUserWallet = Keypair.generate();
      
      const airdropSig = await provider.connection.requestAirdrop(
        eventUserWallet.publicKey,
        anchor.web3.LAMPORTS_PER_SOL
      );
      await provider.connection.confirmTransaction(airdropSig);

      const [eventSubscriptionPDA] = PublicKey.findProgramAddressSync(
        [Buffer.from("subscription"), eventUserWallet.publicKey.toBuffer()],
        program.programId
      );

      // Listen for events
      let eventReceived = false;
      const listener = program.addEventListener(
        "SubscriptionCreated",
        (event) => {
          console.log("SubscriptionCreated event:", event);
          expect(event.authority.toString()).to.equal(
            eventUserWallet.publicKey.toString()
          );
          expect(event.tier).to.equal(2);
          eventReceived = true;
        }
      );

      await program.methods
        .initializeSubscription(2, new anchor.BN(30))
        .accounts({
          subscription: eventSubscriptionPDA,
          authority: eventUserWallet.publicKey,
          systemProgram: SystemProgram.programId,
        })
        .signers([eventUserWallet])
        .rpc();

      // Wait for event
      await new Promise((resolve) => setTimeout(resolve, 1000));

      await program.removeEventListener(listener);
      expect(eventReceived).to.be.true;
    });
  });
});
