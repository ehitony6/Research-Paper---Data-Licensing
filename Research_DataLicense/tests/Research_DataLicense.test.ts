import { describe, expect, it, beforeEach } from 'vitest';
import { Cl } from '@stacks/transactions';

const accounts = simnet.getAccounts();
const deployer = accounts.get('deployer')!;
const wallet1 = accounts.get('wallet_1')!;
const wallet2 = accounts.get('wallet_2')!;

describe('ScienceHub Research Paper & Data Licensing', () => {
  
  beforeEach(() => {
    simnet.setEpoch('3.0');
  });

  describe('Publishing Papers', () => {
    it('should allow author to publish a research paper', () => {
      const timestamp = 1704067200; // 2024-01-01
      
      const { result } = simnet.callPublicFn(
        'Research_DataLicense',
        'publish-paper',
        [
          Cl.stringAscii('Quantum Computing Advances in 2024'),
          Cl.stringAscii('QmX7Kj9P2hN8vR3qL4mS6tY1wZ5cB9fD3eA8gH2jK4nM7p'),
          Cl.uint(1000000), // 1 STX
          Cl.stringAscii('Commercial'),
          Cl.uint(timestamp)
        ],
        deployer
      );

      expect(result).toBeOk(Cl.uint(1));
    });

    it('should reject paper with zero price', () => {
      const timestamp = 1704067200;
      
      const { result } = simnet.callPublicFn(
        'Research_DataLicense',
        'publish-paper',
        [
          Cl.stringAscii('Free Paper'),
          Cl.stringAscii('QmTestHash123'),
          Cl.uint(0),
          Cl.stringAscii('Open'),
          Cl.uint(timestamp)
        ],
        deployer
      );

      expect(result).toBeErr(Cl.uint(104)); // err-invalid-price
    });

    it('should track author stats after publishing', () => {
      const timestamp = 1704067200;
      
      simnet.callPublicFn(
        'Research_DataLicense',
        'publish-paper',
        [
          Cl.stringAscii('AI Ethics Research'),
          Cl.stringAscii('QmAIHash456'),
          Cl.uint(500000),
          Cl.stringAscii('Academic'),
          Cl.uint(timestamp)
        ],
        wallet1
      );

      const { result } = simnet.callReadOnlyFn(
        'Research_DataLicense',
        'get-author-stats',
        [Cl.principal(wallet1)],
        wallet1
      );

      const stats = result.expectSome();
      expect(stats).toHaveClarityType(ClarityType.ResponseOk);
      expect(Cl.prettyPrint(stats)).toContain('total-papers: u1');
    });
  });

  describe('Purchasing Licenses', () => {
    it('should allow user to purchase license for a paper', () => {
      const publishTime = 1704067200;
      const purchaseTime = 1704153600; // Next day
      const duration = 2592000; // 30 days in seconds
      
      // First publish a paper
      simnet.callPublicFn(
        'Research_DataLicense',
        'publish-paper',
        [
          Cl.stringAscii('Machine Learning Study'),
          Cl.stringAscii('QmMLHash789'),
          Cl.uint(2000000), // 2 STX
          Cl.stringAscii('Commercial'),
          Cl.uint(publishTime)
        ],
        wallet1
      );

      // Purchase license
      const { result } = simnet.callPublicFn(
        'Research_DataLicense',
        'purchase-license',
        [
          Cl.uint(1), // paper-id
          Cl.uint(duration),
          Cl.uint(purchaseTime)
        ],
        wallet2
      );

      expect(result).toBeOk(Cl.uint(1)); // license-id
    });

    it('should verify user has valid license', () => {
      const publishTime = 1704067200;
      const purchaseTime = 1704153600;
      const duration = 2592000;
      const checkTime = 1704240000; // Within license period
      
      // Publish and purchase
      simnet.callPublicFn(
        'Research_DataLicense',
        'publish-paper',
        [
          Cl.stringAscii('Data Science Methods'),
          Cl.stringAscii('QmDSHash111'),
          Cl.uint(1500000),
          Cl.stringAscii('Academic'),
          Cl.uint(publishTime)
        ],
        wallet1
      );

      simnet.callPublicFn(
        'Research_DataLicense',
        'purchase-license',
        [
          Cl.uint(1),
          Cl.uint(duration),
          Cl.uint(purchaseTime)
        ],
        wallet2
      );

      // Check license validity
      const { result } = simnet.callReadOnlyFn(
        'Research_DataLicense',
        'has-valid-license',
        [
          Cl.principal(wallet2),
          Cl.uint(1),
          Cl.uint(checkTime)
        ],
        wallet2
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it('should reject duplicate license purchase', () => {
      const publishTime = 1704067200;
      const purchaseTime = 1704153600;
      const duration = 2592000;
      
      // Publish paper
      simnet.callPublicFn(
        'Research_DataLicense',
        'publish-paper',
        [
          Cl.stringAscii('Blockchain Research'),
          Cl.stringAscii('QmBCHash222'),
          Cl.uint(1000000),
          Cl.stringAscii('Commercial'),
          Cl.uint(publishTime)
        ],
        wallet1
      );

      // First purchase
      simnet.callPublicFn(
        'Research_DataLicense',
        'purchase-license',
        [Cl.uint(1), Cl.uint(duration), Cl.uint(purchaseTime)],
        wallet2
      );

      // Second purchase attempt
      const { result } = simnet.callPublicFn(
        'Research_DataLicense',
        'purchase-license',
        [Cl.uint(1), Cl.uint(duration), Cl.uint(purchaseTime)],
        wallet2
      );

      expect(result).toBeErr(Cl.uint(106)); // err-already-licensed
    });
  });

  describe('Paper Management', () => {
    it('should allow author to update paper price', () => {
      const timestamp = 1704067200;
      
      simnet.callPublicFn(
        'Research_DataLicense',
        'publish-paper',
        [
          Cl.stringAscii('Climate Change Analysis'),
          Cl.stringAscii('QmCCHash333'),
          Cl.uint(3000000),
          Cl.stringAscii('Academic'),
          Cl.uint(timestamp)
        ],
        wallet1
      );

      const { result } = simnet.callPublicFn(
        'Research_DataLicense',
        'update-paper-price',
        [Cl.uint(1), Cl.uint(2500000)],
        wallet1
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it('should reject price update from non-author', () => {
      const timestamp = 1704067200;
      
      simnet.callPublicFn(
        'Research_DataLicense',
        'publish-paper',
        [
          Cl.stringAscii('Neuroscience Study'),
          Cl.stringAscii('QmNSHash444'),
          Cl.uint(2000000),
          Cl.stringAscii('Commercial'),
          Cl.uint(timestamp)
        ],
        wallet1
      );

      const { result } = simnet.callPublicFn(
        'Research_DataLicense',
        'update-paper-price',
        [Cl.uint(1), Cl.uint(1500000)],
        wallet2 // Different user
      );

      expect(result).toBeErr(Cl.uint(102)); // err-unauthorized
    });

    it('should allow author to deactivate paper', () => {
      const timestamp = 1704067200;
      
      simnet.callPublicFn(
        'Research_DataLicense',
        'publish-paper',
        [
          Cl.stringAscii('Deprecated Research'),
          Cl.stringAscii('QmDepHash555'),
          Cl.uint(1000000),
          Cl.stringAscii('Academic'),
          Cl.uint(timestamp)
        ],
        wallet1
      );

      const { result } = simnet.callPublicFn(
        'Research_DataLicense',
        'deactivate-paper',
        [Cl.uint(1)],
        wallet1
      );

      expect(result).toBeOk(Cl.bool(true));
    });
  });

  describe('Citations', () => {
    it('should allow adding citations between papers', () => {
      const timestamp = 1704067200;
      
      // Publish two papers
      simnet.callPublicFn(
        'Research_DataLicense',
        'publish-paper',
        [
          Cl.stringAscii('Original Research'),
          Cl.stringAscii('QmOrigHash666'),
          Cl.uint(1000000),
          Cl.stringAscii('Academic'),
          Cl.uint(timestamp)
        ],
        wallet1
      );

      simnet.callPublicFn(
        'Research_DataLicense',
        'publish-paper',
        [
          Cl.stringAscii('Follow-up Study'),
          Cl.stringAscii('QmFollowHash777'),
          Cl.uint(1500000),
          Cl.stringAscii('Academic'),
          Cl.uint(timestamp)
        ],
        wallet2
      );

      // Add citation
      const { result } = simnet.callPublicFn(
        'Research_DataLicense',
        'add-citation',
        [Cl.uint(2), Cl.uint(1)], // Paper 2 cites Paper 1
        wallet2
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it('should reject self-citation', () => {
      const timestamp = 1704067200;
      
      simnet.callPublicFn(
        'Research_DataLicense',
        'publish-paper',
        [
          Cl.stringAscii('Self-Citing Paper'),
          Cl.stringAscii('QmSelfHash888'),
          Cl.uint(1000000),
          Cl.stringAscii('Academic'),
          Cl.uint(timestamp)
        ],
        wallet1
      );

      const { result } = simnet.callPublicFn(
        'Research_DataLicense',
        'add-citation',
        [Cl.uint(1), Cl.uint(1)], // Same paper
        wallet1
      );

      expect(result).toBeErr(Cl.uint(107)); // err-invalid-input
    });
  });

  describe('Reviews', () => {
    it('should allow licensed user to submit review', () => {
      const publishTime = 1704067200;
      const purchaseTime = 1704153600;
      const reviewTime = 1704240000;
      const duration = 2592000;
      
      // Publish and purchase license
      simnet.callPublicFn(
        'Research_DataLicense',
        'publish-paper',
        [
          Cl.stringAscii('Reviewable Paper'),
          Cl.stringAscii('QmRevHash999'),
          Cl.uint(1000000),
          Cl.stringAscii('Academic'),
          Cl.uint(publishTime)
        ],
        wallet1
      );

      simnet.callPublicFn(
        'Research_DataLicense',
        'purchase-license',
        [Cl.uint(1), Cl.uint(duration), Cl.uint(purchaseTime)],
        wallet2
      );

      // Submit review
      const { result } = simnet.callPublicFn(
        'Research_DataLicense',
        'submit-review',
        [
          Cl.uint(1),
          Cl.uint(5),
          Cl.stringAscii('Excellent research with solid methodology'),
          Cl.uint(reviewTime)
        ],
        wallet2
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it('should reject review from unlicensed user', () => {
      const publishTime = 1704067200;
      const reviewTime = 1704240000;
      
      simnet.callPublicFn(
        'Research_DataLicense',
        'publish-paper',
        [
          Cl.stringAscii('Protected Paper'),
          Cl.stringAscii('QmProtHash000'),
          Cl.uint(1000000),
          Cl.stringAscii('Commercial'),
          Cl.uint(publishTime)
        ],
        wallet1
      );

      const { result } = simnet.callPublicFn(
        'Research_DataLicense',
        'submit-review',
        [
          Cl.uint(1),
          Cl.uint(4),
          Cl.stringAscii('Unauthorized review attempt'),
          Cl.uint(reviewTime)
        ],
        wallet2 // No license
      );

      expect(result).toBeErr(Cl.uint(102)); // err-unauthorized
    });
  });

  describe('Platform Administration', () => {
    it('should allow owner to update platform fee', () => {
      const { result } = simnet.callPublicFn(
        'Research_DataLicense',
        'set-platform-fee',
        [Cl.uint(10)], // 10%
        deployer
      );

      expect(result).toBeOk(Cl.bool(true));
    });

    it('should reject fee update from non-owner', () => {
      const { result } = simnet.callPublicFn(
        'Research_DataLicense',
        'set-platform-fee',
        [Cl.uint(15)],
        wallet1 // Not owner
      );

      expect(result).toBeErr(Cl.uint(100)); // err-owner-only
    });

    it('should reject fee above maximum', () => {
      const { result } = simnet.callPublicFn(
        'Research_DataLicense',
        'set-platform-fee',
        [Cl.uint(25)], // Above 20% max
        deployer
      );

      expect(result).toBeErr(Cl.uint(107)); // err-invalid-input
    });
  });
});