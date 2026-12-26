import { z } from "zod";
import { connect } from "../connection.ts";
import { verify } from "otplib";
const { STAFF_ID, STAFF_ROLE, STAFF_SECRET, STAFF_CODE, STAFF_REASON } =
  process.env;
const uid = z.uuid().parse(STAFF_ID),
  role = z.enum(["support", "safety", "finance", "admin"]).parse(STAFF_ROLE);
const reason = z.string().min(10).parse(STAFF_REASON);
const secret = z.string().min(24).parse(STAFF_SECRET);
if (!(await verify({ secret, token: z.string().parse(STAFF_CODE) })).valid)
  throw Error("Invalid authenticator code");
const pool = connect(true),
  c = await pool.connect();
try {
  await c.query("begin");
  const result = await c.query(
    "update accounts set role=$1,mfa=$2 where id=$3 and verified and active and role is null returning id",
    [role, secret, uid],
  );
  if (result.rowCount !== 1)
    throw Error("Expected one verified, active non-staff account");
  await c.query("delete from sessions where uid=$1", [uid]);
  await c.query("insert into audit(action,subject,reason) values($1,$2,$3)", [
    "provision " + role,
    uid,
    reason,
  ]);
  await c.query("commit");
} catch (e) {
  await c.query("rollback");
  throw e;
} finally {
  c.release();
  await pool.end();
}
