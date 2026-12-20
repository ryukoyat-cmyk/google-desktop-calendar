const test = require("node:test"),
  a = require("node:assert/strict");
const { open } = require("../src/local.cjs"),
  { operation, flush } = require("../src/policy.cjs");
const codec = {
  isEncryptionAvailable: () => true,
  encryptString: (s) => Buffer.from(s).reverse(),
  decryptString: (b) => b.reverse().toString(),
}; // mock only
const state = () => ({
  owner: "A",
  queue: [],
  events: [],
  tasks: [],
  lists: [{ id: "t" }],
  calendars: [{ id: "c", accessRole: "writer" }],
});
const x = { title: "Demo", date: "2026-12-01", kind: "event", group: "c" };
test("fail closed", () =>
  a.throws(() => open(":memory:", { isEncryptionAvailable: () => false })));
test("codec and purge", () => {
  const d = open(":memory:", codec),
    s = state();
  s.queue.push(operation(x, s));
  d.save(s);
  a.equal(d.load().queue[0].owner, "A");
  d.clear();
  a.equal(d.load(), null);
  d.close();
});
for (const change of [
  { force: true },
  { remove: true },
  { id: "unknown" },
  { date: "2026-02-30" },
  { kind: "other" },
  { title: "" },
])
  test(JSON.stringify(change), () =>
    a.throws(() => operation({ ...x, ...change }, state())),
  );
test("reader", () => {
  const s = state();
  s.calendars[0].accessRole = "reader";
  a.throws(() => operation(x, s));
});
test("account boundary", async () => {
  const s = state();
  s.queue.push(operation(x, s));
  s.owner = "B";
  let n = 0;
  await a.rejects(
    flush(
      s,
      () => {},
      () => n++,
    ),
  );
  a.equal(n, 0);
});
test("ambiguous task not retried, FIFO halted", async () => {
  const s = state();
  s.queue.push(
    operation({ ...x, group: "t", kind: "task" }, s),
    operation(x, s),
  );
  let n = 0;
  for (let i = 0; i < 2; i++)
    await flush(
      s,
      () => {},
      () => {
        n++;
        throw Error();
      },
    );
  a.equal(n, 1);
  a.equal(s.queue.length, 2);
});
test("stable event identifier", async () => {
  const s = state(),
    ids = [];
  s.queue.push(operation(x, s));
  await flush(
    s,
    () => {},
    (q) => {
      ids.push(q.op);
      throw Error();
    },
  );
  await flush(
    s,
    () => {},
    (q) => ids.push(q.op),
  );
  a.equal(ids[0], ids[1]);
  a.equal(s.queue.length, 0);
});
test("interrupted operation blocked", async () => {
  const s = state();
  s.queue.push({ ...operation(x, s), sending: true });
  await flush(
    s,
    () => {},
    () => a.fail(),
  );
  a.ok(s.queue[0].conflict);
});
test("etag mismatch held", async () => {
  const s = state();
  s.queue.push(operation(x, s));
  await flush(
    s,
    () => {},
    () => {
      throw { status: 412 };
    },
  );
  a.ok(s.queue[0].conflict);
});
const fit=require('../src/bounds.cjs')
const area={x:0,y:0,width:1280,height:680}
test('disconnected display',()=>a.deepEqual(fit({x:2500,y:0,width:1900,height:1080},[area]),area))
test('negative monitor position',()=>a.equal(fit({x:-1200,y:0},[area,{...area,x:-1280}]).x,-1200))
test('small screen',()=>a.equal(fit(null,[area]).height,680))
