/**
 * E2E against the built web app + mock Navidrome, driven through Chrome DevTools Protocol (no extra deps).
 *   bun tools/e2e-web.ts <appUrl> <mockUrl> <outDir> [width] [height]
 * Requires Chrome started with --remote-debugging-port=9333.
 */
const [appUrl, mockUrl, out, W = "1280", H = "800"] = process.argv.slice(2);
for (const t of (await (await fetch("http://localhost:9333/json")).json()) as { id: string; type: string }[]) if (t.type === "page") await fetch(`http://localhost:9333/json/close/${t.id}`).catch(() => {}); // stale tabs hold IndexedDB connections
const targets = (await (await fetch("http://localhost:9333/json/new?about:blank", { method: "PUT" })).json()) as { webSocketDebuggerUrl: string };
const targetId = (targets as unknown as { id: string }).id;
const ws = new WebSocket(targets.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r as never));
let id = 0; const pending = new Map<number, (v: any) => void>(); const logs: string[] = [];
ws.onmessage = (m) => { const d = JSON.parse(String(m.data)); if (d.id && pending.has(d.id)) pending.get(d.id)!(d); else if (d.method === "Runtime.consoleAPICalled") logs.push((d.params.type === "error" ? "Error: " : "") + d.params.args.map((a: any) => a.value ?? a.description).join(" ")); else if (d.method === "Runtime.exceptionThrown") logs.push("EXC " + d.params.exceptionDetails.text + " " + (d.params.exceptionDetails.exception?.description ?? "")); };
const send = (method: string, params: object = {}) => new Promise<any>((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ev = async (expr: string) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (!r.result) throw new Error('CDP: ' + JSON.stringify(r.error)); if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails)); return r.result.result.value; };
const shot = async (name: string) => { await new Promise((res) => setTimeout(res, 500)); /* let fades finish */ const r = await send("Page.captureScreenshot", { format: "png" }); await Bun.write(`${out}/${name}.png`, Buffer.from(r.result.data, "base64")); };
const waitFor = async (expr: string, what: string, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await ev(expr)) return; await sleep(100); } { console.log("PAGE TEXT:", (await ev("document.body.innerText")).slice(0, 400), "\nLOGS:", logs.slice(-5)); await shot("zz-timeout"); throw new Error("timeout waiting for " + what); } };
const click = (label: string) => ev(`(()=>{const e=[...document.querySelectorAll('[aria-label]')].find(x=>x.getAttribute('aria-label')===${JSON.stringify(label)}); if(!e) return false; e.click(); return true})()`);
const clickText = (text: string) => ev(`(()=>{const e=[...document.querySelectorAll('[role=button],[role=tab],[role=menuitem],div,span')].filter(x=>x.children.length===0&&x.textContent.trim()===${JSON.stringify(text)}).pop(); if(!e) return false; e.click(); return true})()`);
const fill = (label: string, v: string) => ev(`(()=>{const e=document.querySelector('[aria-label=${JSON.stringify(label)}]'); if(!e) return false; const s=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set; s.call(e,${JSON.stringify(v)}); e.dispatchEvent(new Event('input',{bubbles:true})); return true})()`);
const idbGet = (k: string) => ev(`new Promise((res)=>{const r=indexedDB.open('nava',1); r.onsuccess=()=>{const q=r.result.transaction('kv').objectStore('kv').get(${JSON.stringify(k)}); q.onsuccess=()=>res(q.result??null); q.onerror=()=>res(null)}; r.onerror=()=>res(null)})`);
const text = () => ev("document.body.innerText");
const mock = async (ep: string) => (await (await fetch(`${mockUrl}/rest/${ep}.view?u=demo&t=${new Bun.CryptoHasher("md5").update("demox").digest("hex")}&s=x&v=1.16.1&f=json`)).json())["subsonic-response"];

const results: [string, boolean, string?][] = []; const check = (n: string, ok: boolean, d?: string) => { results.push([n, ok, d]); console.log(ok ? "PASS" : "FAIL", n, d ?? ""); };

await send("Page.enable"); await send("Runtime.enable");
await send("Emulation.setDeviceMetricsOverride", { width: +W, height: +H, deviceScaleFactor: 1, mobile: +W < 600 });
await send("Page.navigate", { url: appUrl }); await sleep(1500);
await ev("new Promise(r=>{const d=indexedDB.deleteDatabase('nava'); d.onsuccess=d.onerror=d.onblocked=()=>r(1)})"); await send("Page.navigate", { url: appUrl });
const desktop = +W >= 900;
const has = (label: string) => `!!document.querySelector('[aria-label=${JSON.stringify(label)}]')`;
const sees = (t: string) => `document.body.innerText.includes(${JSON.stringify(t)})`;
const tab = async (label: string) => { await click(label); await sleep(300); };
const openSettings = async () => { if (desktop) await click("Settings"); else { await tab("Library"); await click("Open settings"); } await waitFor(sees("Appearance"), "settings"); };

await waitFor(sees("Add your music"), "welcome screen");
check("welcome shown when nothing is connected", true); await shot("01-welcome");
await clickText("Connect to Navidrome"); await waitFor(has("Server URL"), "login card");

// wrong password
await fill("Server URL", mockUrl); await fill("Username", "demo"); await fill("Password", "wrong"); await clickText("Connect");
await waitFor(sees("Wrong username or password"), "error message");
check("wrong password shows server error", true); await shot("02-signin-error");

// good login
await fill("Password", "demo"); await clickText("Connect");
await waitFor(sees("Refresh library"), "library after login");
await sleep(500); await shot("04-library");
await tab("Home"); await waitFor(sees("Picked for you"), "home");
check("login leads to Home's picks", true); await shot("03-home");
const order = () => ev(`[...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label')).filter(l=>/^Pick: /.test(l))`);
const first = await order();
check("picks list songs, with a reason when reasons differ", first.length >= 5 && first.every((l: string) => /^Pick: .+, .+\./.test(l)), first[0]);
await ev("new Promise(r=>setTimeout(r,1200))");
check("picks do not reshuffle by themselves", JSON.stringify((await order()).map((l: string) => l)) === JSON.stringify(first.map((l: string) => l)));
check("Home also suggests albums", /Albums to start with|Never played|From artists you play/.test(await text()));
check("credentials persisted", ((await idbGet('nava.navidrome.credentials')) ?? '').includes('demo'));

// Home picks play directly and hold still
const listed = await order();
await clickText("Play all"); await waitFor(has("Open player"), "playing from home"); await sleep(600);
check("Play all starts with the first pick", (await ev(`document.querySelector('[aria-label="Open player"]').textContent`)).includes(listed[0].slice(6).split(", ")[0]), listed[0]);
check("picks stay put while playing", JSON.stringify((await order()).map((l: string) => l.split(".")[0])) === JSON.stringify(listed.map((l: string) => l.split(".")[0])));
await shot("03b-home-started");
await clickText("New picks"); await sleep(400);
check("New picks changes the list", JSON.stringify(await order()) !== JSON.stringify(listed));
check("Home has no Flow controls", !(await text()).includes("Start Flow"));
check("Home has rows of recommendations", (await text()).includes("from your library") && (await text()).includes("Artists to get to know"));
// Flow has its own tab; Start plays what it listed
await tab("Flow"); await waitFor(sees("It would start with"), "flow page"); await shot("03c-flow-idle");
const flowList = () => ev(`[...document.querySelectorAll('[aria-label]')].map(e=>e.getAttribute('aria-label')).filter(l=>/^(Flow pick|Up next): /.test(l)).map(l=>l.replace(/^[^:]+: /,'').split('.')[0])`);
const planned = await flowList();
await clickText("Start Flow"); await waitFor(sees("End Flow"), "flow running"); await sleep(600);
const next = await flowList();
check("Flow starts with what the page listed", (await text()).includes(planned[0].split(", ")[0]) && JSON.stringify(next.slice(0, 3)) === JSON.stringify(planned.slice(1, 4)), `${planned.slice(0, 2)} -> ${next.slice(0, 2)}`);
await shot("03d-flow-active"); await clickText("End Flow"); await sleep(400);

// search
await tab("Search"); await waitFor(has("Search your library"), "search field");
await fill("Search your library", "ember"); await waitFor(has("More actions for Ember 2"), "search results", 5000);
await ev(`(() => { const i = document.querySelector('[aria-label="Search your library"]'); i.focus(); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true })); })()`); await sleep(300);
await fill("Search your library", ""); await waitFor(sees("Recent searches"), "search history", 5000);
check("search is remembered", await ev(`!!document.querySelector('[aria-label="Search again for ember"]')`)); await shot("05b-history");
await click("Search again for ember"); await waitFor(has("More actions for Ember 2"), "results from history", 5000);
check("server search returns matches", (await text()).includes("Ember 2")); await shot("05-search");

// play a track
await click("Ember 1, Aurora Vale · Halcyon 1");
await waitFor(has("Open player"), "mini player");
check("mini player appears after tapping a track", true);
await sleep(2500); await shot("06-playing");

// full player
await click("Open player"); await waitFor(has("Close now playing"), "full player"); await shot("07-player");
await click("Add to favorites"); await sleep(300);
check("favorite persisted locally", ((await idbGet('nava.favorites')) ?? '').length > 2);
await clickText((await text()).match(/Up Next · \d+/)![0]); await waitFor(has("Close Up next"), "queue"); await shot("08-queue");
check("queue lists the search results (Ember 1, Ember 2)", /Ember 2/.test(await text()));
await click("Close Up next");
await click("Next track"); await sleep(600);
check("next track advances to Ember 2", (await text()).includes("Ember 2\nAurora Vale"));
await sleep(1500); await shot("08b-next");
const elapsed = async () => (await text()).match(/(\d+:\d\d)\s+\d+:\d\d\s+Up Next/)?.[1] ?? (await text()).match(/(\d+:\d\d)\s*\n\s*\d+:\d\d/)?.[1];
const before = await elapsed(); await sleep(1200); const after = await elapsed();
check("playback progresses (elapsed time moved)", !!before && !!after && before !== after, `${before} -> ${after}`);
await click("Pause"); await sleep(300); check("pause toggles control to Play", await ev(has("Play")));
await click("Play"); await sleep(300); check("play toggles control back to Pause", await ev(has("Pause")));

// settings: theme switch
await click("Close now playing"); await openSettings(); await shot("09-settings");
await clickText("Light"); await sleep(400); await shot("10-light");
await clickText("AMOLED"); await sleep(400); await shot("11-amoled");
check("theme persisted", (await idbGet('nava.theme')) === '"amoled"');
await clickText("Dark"); await click("Close settings"); await sleep(400);

// ---- offline downloads, Flow, playlists, handoff ----
await tab("Search"); await fill("Search your library", "ember"); await waitFor(has("More actions for Ember 2"), "search again", 5000);
await click("More actions for Ember 2"); await waitFor(sees("Download for offline"), "track menu"); await shot("11b-menu");
{ const tx = await text(); check("track menu offers queue, playlist, download, flow actions", ["Play next", "Add to queue", "Add to playlist", "Download for offline", "More like this", "Never play in Flow"].every((t) => tx.includes(t))); }
await clickText("Download for offline"); await sleep(1500);
check("download completes: row shows Downloaded", await ev(has("Downloaded")));
const cached = await ev("caches.keys().then(async ks => { let n = 0; for (const k of ks) n += (await (await caches.open(k)).keys()).length; return n })");
check("downloaded audio stored in Cache API", cached >= 1, String(cached));
await openSettings(); await waitFor(sees("Downloads"), "settings downloads");
check("settings reports 1 download", (await text()).includes("1 tracks ·")); await shot("12-downloads");
await clickText("Remove all downloads"); await sleep(400);
check("remove all downloads empties the store", (await text()).includes("0 tracks ·"));
await click("Close settings"); await sleep(400);

// Flow: the queue already playing can be handed to it
await tab("Flow"); await waitFor(sees("Start Flow"), "flow with a queue"); await shot("13b-flow-ready");
await clickText("Start Flow"); await waitFor(sees("End Flow"), "flow running", 6000);
await click("Open player"); await waitFor(has("Nava Flow controls"), "flow controls", 6000);
check("Flow starts and shows feedback controls", true); await shot("13-flow");
await clickText("Less like this"); await sleep(300);
check("Flow feedback persisted", ((await idbGet('nava.taste-profile.v1')) ?? '').includes('-1'));
const upNext = Number((await text()).match(/Up Next · (\d+)/)?.[1] ?? 0);
check("Flow queue refilled with 20+ tracks", upNext >= 20, String(upNext));
await clickText(`Up Next · ${upNext}`); await sleep(300); await shot("14-flow-queue");
await click("Close now playing"); await sleep(400);
await clickText("End Flow"); await sleep(400);
check("Flow can be ended from its page", !(await text()).includes("End Flow"));

// Playlists: create, add, rename, duplicate
await tab("Playlists"); await clickText("Create playlist"); await waitFor(has("Playlist name"), "name dialog");
await fill("Playlist name", "Road"); await clickText("Create"); await sleep(400);
await clickText("Add tracks"); await waitFor(has("Search songs"), "add tracks"); await fill("Search songs", "harbor"); await sleep(400); await click("Add Harbor 1"); await sleep(300);
check("add-tracks picker adds a song", /"Road":\["s/.test((await idbGet('nava.local.playlists')) ?? ''));
await click("Close add tracks"); await sleep(400); await click("Rename playlist"); await waitFor(has("Playlist name"), "rename dialog"); await fill("Playlist name", "Roadtrip"); await clickText("Save"); await sleep(400);
check("playlist renamed", (await text()).includes("Roadtrip"));
await click("Duplicate playlist"); await sleep(400);
check("playlist duplicated", (await text()).includes("Roadtrip copy")); await shot("15-playlists");
await click("Delete playlist"); await waitFor(sees("Delete playlist?"), "confirm"); await clickText("Delete"); await sleep(400);
check("delete asks first, then removes one playlist", (((await idbGet('nava.local.playlists')) ?? '').match(/Roadtrip/g) ?? []).length === 1);

await tab("Library"); await waitFor(sees("Liked songs"), "library collections", 5000); await shot("15a-library");
check("Library shows the user's playlists and liked songs", await ev(`!![...document.querySelectorAll('[aria-label]')].find(e=>/^Roadtrip.*, \\d+ tracks?$/.test(e.getAttribute('aria-label')))`) && (await text()).includes("Liked songs"));
await ev(`[...document.querySelectorAll('[aria-label]')].find(e=>/^Roadtrip.*, \\d+ tracks?$/.test(e.getAttribute('aria-label'))).click()`); await waitFor(has("Play playlist"), "playlist page", 5000); await shot("15a2-playlist");
check("a playlist opens from Library", true);
await click("Rename playlist"); await waitFor(has("Playlist name"), "rename on page"); await fill("Playlist name", "Night drive"); await clickText("Save"); await sleep(600);
check("renaming keeps the playlist page open under the new name", (await text()).includes("Night drive") && await ev(has("Play playlist")));
await click("Back"); await sleep(400);
await clickText("See all"); await waitFor(has("Ember 1, Aurora Vale · Halcyon 1"), "favorites");
check("favorites page lists the hearted track", (await text()).includes("Ember 1")); await shot("15b-favorites");
await tab("Library"); await clickText("Listening stats"); await waitFor(sees("recorded"), "stats"); await shot("15c-stats");

// Handoff: another device saved a queue on the server
const t = new Bun.CryptoHasher("md5").update("demox").digest("hex");
await fetch(`${mockUrl}/rest/savePlayQueue.view?u=demo&t=${t}&s=x&v=1.16.1&f=json&c=${encodeURIComponent("Nava · Studio Mac · 9f9f")}&id=s013&id=s014&current=s013&position=61000`);
await send("Page.navigate", { url: appUrl });
await waitFor("document.body.innerText.includes('Continue from Studio Mac')", "handoff banner", 10000);
check("handoff banner names the other device", true); await shot("16-handoff");
await clickText("Continue here"); await sleep(800);
await shot("16b-accepted"); { const tx = await text(); const hasPlay = await ev("!!document.querySelector('[aria-label=\"Play\"]')"); check("accepting handoff loads that queue, paused", tx.includes("Signal 2") && hasPlay, `play=${hasPlay} ` + tx.replace(/\n/g, " | ").slice(0, 160)); }
check("banner gone after accepting", !(await text()).includes("Continue from"));
await send("Page.navigate", { url: appUrl }); await sleep(2500);
check("no banner again once the queues match", !(await text()).includes("Continue from"));
await click("Next track"); await sleep(2500);
const st = await mock("__state"); check("this device saved its queue to the server as Nava · <name> · <tag>", /^Nava · .+ · [0-9a-f]{4}$/.test(st.playQueue?.changedBy ?? ""), st.playQueue?.changedBy);

// artist and album pages
await tab("Library"); await clickText("Artists"); await sleep(400);
const clickLabel = (re: string) => ev(`(() => { const e = [...document.querySelectorAll('[aria-label]')].find(e => ${re}.test(e.getAttribute('aria-label')) && e.offsetParent !== null); e?.click(); return !!e; })()`);
await clickLabel("/^Aurora Vale, \\d+ albums/"); await waitFor(sees("Show all 8 songs"), "artist page"); await sleep(800);
const pictures = () => ev(`[...document.querySelectorAll('img')].map(i => i.src).filter(s => /getCoverArt.*[?&]id=ar-/.test(s)).length`);
check("artist page shows the picture from Navidrome", (await pictures()) > 0);
await shot("18-artist");
await clickLabel("/^Halcyon 1, 4 songs$/"); await waitFor(has("Artist: Aurora Vale"), "album page"); await sleep(600);
const numbers = await ev(`[...document.querySelectorAll('[aria-label]')].map(e => e.getAttribute('aria-label').match(/, track (\\d+)$/)?.[1]).filter(Boolean).join()`);
check("album songs are listed by track number", numbers === "1,2,3,4", numbers);
await shot("19-album");
const onTop = `document.elementFromPoint(40, innerHeight - 30)?.closest('[aria-label="Open player"]')`;
check("the mini player is on the album page", await ev(`!!${onTop}`));
await ev(`${onTop}?.click()`); await waitFor(has("Close now playing"), "player from the album page", 5000);
await click("Close now playing"); await sleep(600);
check("closing the player returns to the album", await ev(has("Artist: Aurora Vale")));
await click("Back"); await sleep(400);

const errors = logs.filter((l) => /EXC|^Error: /.test(l) && !/Failed to load resource/.test(l));
check("no errors or React warnings in the console", errors.length === 0, errors.slice(0, 3).join(" | ").slice(0, 400));
const failed = results.filter((r) => !r[1]).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
await fetch(`http://localhost:9333/json/close/${targetId}`).catch(() => {});
ws.close(); process.exit(failed ? 1 : 0);
