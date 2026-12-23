/**
 * 설치 단추로 만든 교회의 자료 저장소를 배포할 때 자동으로 준비합니다. (npm run build 가 먼저 실행)
 *
 *  - Vercel 에서 Supabase 저장소를 연결하면 생기는 POSTGRES_URL_NON_POOLING 이 있을 때만 동작합니다.
 *    두 값을 직접 붙여 넣어 설치한 교회나 내 컴퓨터에서는 아무것도 하지 않고 넘어갑니다.
 *  - install.sql → yoram_addon.sql → auto_setup.sql 을 차례로 실행합니다. 세 파일 모두 여러 번 실행해도
 *    자료를 지우거나 바꾸지 않으므로, 새 버전을 배포할 때 필요한 구조 변경도 함께 적용됩니다.
 *  - 실패하면 배포를 멈춥니다. 이미 쓰던 교회는 직전 버전이 그대로 열려 있습니다.
 */
import { readFile } from "node:fs/promises";
import tls from "node:tls";
import pg from "pg";

const SQL_FILES = [
  { file: "install.sql", success: "설치 완료" },
  { file: "yoram_addon.sql", success: "요람 확장팩 설치 완료" },
  { file: "auto_setup.sql", success: "자동 설정 완료" },
];
/** 방금 만든 저장소는 준비되는 데 몇 분 걸릴 수 있음 */
const READY_TIMEOUT_MS = Number(process.env.SETUP_READY_TIMEOUT_MS ?? 5 * 60_000);
const RETRY_DELAY_MS = 5_000;

const log = (message) => console.log(`[자료 저장소] ${message}`);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const readSupabaseFile = (name) =>
  readFile(new URL(`../supabase/${name}`, import.meta.url), "utf8");

async function connect(connectionString, ca) {
  const url = new URL(connectionString);
  const useTls = url.searchParams.get("sslmode") !== "disable";
  url.searchParams.delete("sslmode");
  const client = new pg.Client({
    connectionString: url.toString(),
    ssl: useTls ? { ca: [...tls.rootCertificates, ca] } : false,
    connectionTimeoutMillis: 15_000,
  });
  client.on("error", () => {});
  await client.connect();
  return client;
}

/** 접속되고, 로그인(auth)과 파일 저장소(storage)의 기본 표까지 만들어질 때까지 기다림 */
async function connectWhenReady(connectionStrings, ca) {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  let lastProblem = "";
  for (;;) {
    for (const connectionString of connectionStrings) {
      let client;
      try {
        client = await connect(connectionString, ca);
        const { rows } = await client.query(
          "select to_regclass('auth.users') is not null and to_regclass('storage.objects') is not null as ready"
        );
        if (rows[0].ready) return client;
        lastProblem = "저장소가 아직 준비 중입니다";
      } catch (error) {
        lastProblem = error.message;
      }
      await client?.end().catch(() => {});
    }
    if (Date.now() + RETRY_DELAY_MS > deadline) {
      throw new Error(`저장소에 연결하지 못했습니다 (${lastProblem})`);
    }
    log(`준비되기를 기다리는 중… (${lastProblem})`);
    await sleep(RETRY_DELAY_MS);
  }
}

async function main() {
  const connectionStrings = [
    process.env.POSTGRES_URL_NON_POOLING,
    process.env.POSTGRES_URL,
  ].filter(Boolean);
  if (!process.env.POSTGRES_URL_NON_POOLING) {
    log("설치 단추로 연결한 저장소가 없어 건너뜁니다.");
    return;
  }
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") {
    log("미리보기 배포라서 건너뜁니다.");
    return;
  }

  const client = await connectWhenReady(
    connectionStrings,
    await readSupabaseFile("supabase-ca.crt")
  );
  try {
    await client.query("set lock_timeout = '30s'; set statement_timeout = '180s'");
    // 배포가 겹쳐도 한 번에 하나씩 실행
    await client.query("select pg_advisory_lock(hashtext('church-admin:auto-setup'))");
    for (const { file, success } of SQL_FILES) {
      const results = await client.query(await readSupabaseFile(file));
      const outcome = [results].flat().at(-1)?.rows?.[0]?.["결과"];
      if (outcome !== success) {
        throw new Error(`${file} 확인 결과가 다릅니다: ${outcome ?? "결과 없음"}`);
      }
      log(`${file} — ${outcome}`);
    }
  } finally {
    await client.end().catch(() => {});
  }
}

main().catch((error) => {
  console.error(`[자료 저장소] 준비하지 못해 배포를 멈춥니다: ${error.message}`);
  if (error.detail) console.error(error.detail);
  process.exit(1);
});
