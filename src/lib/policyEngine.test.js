import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  awsCharCount,
  classifyAction,
  sanitizeSid,
  parsePolicyInput,
  analyzePolicy,
  splitPolicy
} from './policyEngine.js';
import { toTerraformHCL, toAwsCli, createZipBytes } from './exporters.js';
import { SAMPLE_POLICIES } from './samples.js';

describe('classifyAction', () => {
  it('classifies standard AWS read actions as read', () => {
    for (const action of [
      's3:GetObject',
      's3:Get*',
      's3:ListBucket',
      'ec2:DescribeInstances',
      'dynamodb:Query',
      'dynamodb:Scan',
      'dynamodb:BatchGetItem',
      's3:HeadObject',
      'logs:FilterLogEvents',
      'sts:GetCallerIdentity'
    ]) {
      assert.equal(classifyAction(action).category, 'read', `Expected ${action} to be read`);
    }
  });

  it('classifies write, admin, wildcard, and state-mutating actions as write', () => {
    for (const action of [
      's3:PutObject',
      's3:DeleteObject',
      'ec2:RunInstances',
      'lambda:InvokeFunction',
      'iam:PassRole',
      'sts:AssumeRole',
      'kms:Decrypt',
      'sqs:ReceiveMessage',
      's3:*',
      '*'
    ]) {
      assert.equal(classifyAction(action).category, 'write', `Expected ${action} to be write`);
    }
  });

  it('flags broad wildcards and sensitive permissions', () => {
    assert.equal(classifyAction('*').isGlobalWildcard, true);
    assert.equal(classifyAction('s3:*').isServiceWildcard, true);
    assert.equal(classifyAction('iam:PassRole').isSensitive, true);
  });
});

describe('sanitizeSid', () => {
  it('strips non-alphanumeric characters to satisfy AWS IAM Sid rules', () => {
    assert.equal(sanitizeSid('read-s3_bucket access!'), 'ReadS3BucketAccess');
    assert.equal(sanitizeSid('---', 'Fallback'), 'Fallback');
    assert.match(sanitizeSid('Read S3 & EC2 (Prod)'), /^[A-Za-z0-9]+$/);
  });
});

describe('parsePolicyInput & validation', () => {
  it('accepts a single Statement object (valid AWS IAM syntax)', () => {
    const res = parsePolicyInput({
      Version: '2012-10-17',
      Statement: { Effect: 'Allow', Action: 's3:GetObject', Resource: '*' }
    });
    assert.equal(res.valid, true);
    assert.equal(res.statements.length, 1);
  });

  it('rejects malformed policies with helpful errors', () => {
    assert.equal(parsePolicyInput('{ bad json').valid, false);
    assert.equal(parsePolicyInput({ Version: '2012-10-17' }).valid, false);
    assert.equal(
      parsePolicyInput({
        Version: '2012-10-17',
        Statement: [{ Effect: 'Maybe', Action: 's3:GetObject', Resource: '*' }]
      }).valid,
      false
    );
    assert.equal(
      parsePolicyInput({
        Version: '2012-10-17',
        Statement: [{ Effect: 'Allow', Action: 's3:GetObject', NotAction: 's3:PutObject', Resource: '*' }]
      }).valid,
      false
    );
  });
});

describe('splitPolicy', () => {
  it('splits the oversized platform sample into strictly AWS-compliant policies <= 6144 chars', () => {
    const sample = SAMPLE_POLICIES[0];
    const analysis = analyzePolicy(JSON.stringify(sample.policy), 6144);
    assert.equal(analysis.valid, true);
    assert.equal(analysis.needsSplit, true);
    assert.ok(analysis.awsChars > 6144, `Expected sample > 6144 chars, got ${analysis.awsChars}`);

    const result = splitPolicy(sample.policy, { maxChars: 6144, baseName: sample.baseName });
    assert.ok(result.policies.length >= 2, 'Expected at least 2 split policies');
    assert.equal(result.summary.allCompliant, true);
    assert.ok(result.summary.duplicatesRemoved > 0, 'Expected duplicate actions to be removed');

    for (const p of result.policies) {
      assert.ok(p.awsChars <= 6144, `Policy ${p.filename} exceeded 6144 chars: ${p.awsChars}`);
      assert.equal(awsCharCount(p.document), p.awsChars);
      // Every Sid must be strictly alphanumeric
      for (const st of p.document.Statement) {
        if (st.Sid) {
          assert.match(st.Sid, /^[A-Za-z0-9]+$/);
        }
      }
    }
  });

  it('cleanly separates Read and Write into separate policy files when enabled', () => {
    const policy = {
      Version: '2012-10-17',
      Statement: [
        {
          Effect: 'Allow',
          Action: ['s3:GetObject', 's3:ListBucket', 's3:PutObject', 's3:DeleteObject'],
          Resource: 'arn:aws:s3:::my-bucket/*'
        },
        {
          Effect: 'Deny',
          Action: 's3:DeleteBucket',
          Resource: '*'
        }
      ]
    };

    const result = splitPolicy(policy, {
      separateReadWriteStatements: true,
      separateReadWritePolicies: true,
      baseName: 'app'
    });

    assert.equal(result.policies.length, 3);
    assert.equal(result.policies[0].filename, 'app-read.json');
    assert.equal(result.policies[1].filename, 'app-write.json');
    assert.equal(result.policies[2].filename, 'app-deny.json');
    assert.deepEqual(result.policies[0].document.Statement[0].Action, ['s3:GetObject', 's3:ListBucket']);
    assert.deepEqual(result.policies[1].document.Statement[0].Action, ['s3:DeleteObject', 's3:PutObject']);
    assert.equal(result.policies[2].document.Statement[0].Effect, 'Deny');
  });

  it('never merges statements with different Conditions or Resources', () => {
    const sample = SAMPLE_POLICIES[2];
    const result = splitPolicy(sample.policy, { maxChars: 6144 });
    const statements = result.policies.flatMap((p) => p.document.Statement);

    const financeConditional = statements.filter(
      (s) => s.Condition?.StringEquals?.['aws:PrincipalTag/Department'] === 'Finance'
    );
    const denyMfa = statements.filter((s) => s.Effect === 'Deny');

    assert.equal(financeConditional.length, 2); // Read + Write separated, both keeping Condition
    assert.equal(denyMfa.length, 1);
    assert.deepEqual(denyMfa[0].Condition, { BoolIfExists: { 'aws:MultiFactorAuthPresent': 'false' } });
  });

  it('deduplicates actions and subsumes actions covered by wildcards', () => {
    const sample = SAMPLE_POLICIES[1];
    const result = splitPolicy(sample.policy, {
      cleanDuplicates: true,
      subsumeWildcards: true
    });
    assert.ok(result.summary.duplicatesRemoved >= 2);
    assert.ok(result.summary.wildcardsSubsumed >= 2);
    assert.ok(result.summary.statementsMerged >= 1);
  });

  it('chunks a single statement with hundreds of actions under a small custom limit (2048 chars)', () => {
    const manyActions = Array.from({ length: 120 }, (_, i) => `s3:GetCustomMetric${String(i).padStart(3, '0')}`);
    const policy = {
      Version: '2012-10-17',
      Statement: [{ Effect: 'Allow', Action: manyActions, Resource: '*' }]
    };

    const result = splitPolicy(policy, { maxChars: 2048 });
    assert.ok(result.policies.length >= 2);
    const allOutActions = result.policies.flatMap((p) =>
      p.document.Statement.flatMap((s) => (Array.isArray(s.Action) ? s.Action : [s.Action]))
    );
    assert.equal(allOutActions.length, 120);
    for (const p of result.policies) {
      assert.ok(p.awsChars <= 2048, `Expected <= 2048 chars, got ${p.awsChars}`);
    }
  });

  it('preserves NotAction statements intact without splitting or mutating them', () => {
    const policy = {
      Version: '2012-10-17',
      Statement: [
        {
          Sid: 'DenyNonIAM',
          Effect: 'Deny',
          NotAction: ['iam:*', 'sts:GetCallerIdentity'],
          Resource: '*'
        }
      ]
    };
    const result = splitPolicy(policy);
    const stmt = result.policies[0].document.Statement[0];
    assert.ok(stmt.NotAction);
    assert.equal(stmt.Action, undefined);
    assert.ok(result.insights.some((i) => i.title.includes('NotAction')));
  });
});

describe('exporters', () => {
  it('generates valid Terraform HCL, AWS CLI script, and PKZIP archive', () => {
    const result = splitPolicy(SAMPLE_POLICIES[0].policy, { maxChars: 6144, baseName: 'platform' });
    const hcl = toTerraformHCL(result.policies, 'app-role');
    assert.ok(hcl.includes('resource "aws_iam_policy" "platform_part_1"'));
    assert.ok(hcl.includes('resource "aws_iam_role_policy_attachment"'));

    const cli = toAwsCli(result.policies);
    assert.ok(cli.includes('aws iam create-policy'));
    assert.ok(cli.includes('file://platform-part-1.json'));

    const zipBytes = createZipBytes(
      result.policies.map((p) => ({ name: p.filename, content: p.formattedJson }))
    );
    // PKZIP local file header magic bytes: PK\x03\x04
    assert.equal(zipBytes[0], 0x50);
    assert.equal(zipBytes[1], 0x4b);
    assert.equal(zipBytes[2], 0x03);
    assert.equal(zipBytes[3], 0x04);
    assert.ok(zipBytes.length > 500);
  });
});
