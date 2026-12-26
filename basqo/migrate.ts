import { connect } from "./connection.ts";
import { readFileSync } from "node:fs";
const pool = connect(true);
await pool.query(readFileSync("db/001.sql", "utf8"));
await pool.end();
