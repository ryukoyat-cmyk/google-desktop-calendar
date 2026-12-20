const { DatabaseSync } = require("node:sqlite");
function open(file, codec) {
  if (!codec?.isEncryptionAvailable())
    throw Error("Windows 보안 저장소를 사용할 수 없습니다.");
  const db = new DatabaseSync(file);
  db.exec(
    "PRAGMA secure_delete=ON; PRAGMA journal_mode=DELETE; CREATE TABLE IF NOT EXISTS vault(id INTEGER PRIMARY KEY,value BLOB NOT NULL)",
  );
  return {
    load() {
      const row = db.prepare("SELECT value FROM vault WHERE id=1").get();
      return row
        ? JSON.parse(codec.decryptString(Buffer.from(row.value)))
        : null;
    },
    save(state) {
      const bytes = codec.encryptString(JSON.stringify(state));
      db.prepare("INSERT OR REPLACE INTO vault VALUES(1,?)").run(bytes);
    },
    clear() {
      db.exec("DELETE FROM vault; VACUUM");
    },
    close() {
      db.close();
    },
  };
}
module.exports = { open };
