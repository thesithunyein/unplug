import { Buffer } from "buffer";
import {
  ComputeBudgetProgram,
  Ed25519Program,
  PublicKey,
  SystemProgram,
  SYSVAR_INSTRUCTIONS_PUBKEY,
  TransactionInstruction,
} from "@solana/web3.js";

const verifier = new PublicKey("pytd2yyk641x7ak7mkaasSJVXh6YYZnC7wTmtgAyxPt");
const storage = PublicKey.findProgramAddressSync([Buffer.from("storage")], verifier)[0];
const account = (pubkey, isWritable = false, isSigner = false) => ({ pubkey, isWritable, isSigner });

export async function proSettlementInstructions(connection, program, predict, market, payer, base64) {
  if (!/^[A-Za-z0-9+/]{203}=$/.test(base64))
    throw new Error("Paste the signed Pyth Pro report as base64.");
  const report = Buffer.from(base64, "base64");
  if (report.length !== 152 || report.readUInt16LE(100) !== 50)
    throw new Error("This report does not match the committed Pyth Pro rule.");
  const state = await connection.getAccountInfo(storage, "confirmed");
  if (!state?.owner.equals(verifier) || state.data.length < 80)
    throw new Error("Pyth Pro storage is unavailable.");
  const treasury = new PublicKey(state.data.subarray(40, 72));

  // Instruction 0 verifies the envelope carried by instruction 2, after its one-byte opcode.
  const offsets = Buffer.alloc(16);
  offsets[0] = 1;
  [5, 2, 69, 2, 103, 50, 2].forEach((value, index) => offsets.writeUInt16LE(value, 2 + 2 * index));
  return [
    new TransactionInstruction({ programId: Ed25519Program.programId, keys: [], data: offsets }),
    ComputeBudgetProgram.setComputeUnitLimit({ units: 350_000 }),
    new TransactionInstruction({
      programId: program,
      keys: [
        account(payer, true, true),
        account(market.rule, true),
        account(market.authority),
        account(market.market, true),
        account(predict),
        account(verifier),
        account(storage),
        account(treasury, true),
        account(SystemProgram.programId),
        account(SYSVAR_INSTRUCTIONS_PUBKEY),
      ],
      data: Buffer.concat([Buffer.from([3]), report]),
    }),
  ];
}
