const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const esbuild = require("esbuild");

const ROOT = path.resolve(__dirname, "..");

async function loadRuntime() {
  const polyfills = fs.readFileSync(
    path.join(ROOT, "luna-adapter", "polyfills.js"),
    "utf8",
  );
  const built = await esbuild.build({
    entryPoints: [path.join(ROOT, "luna-adapter", "runtime.ts")],
    bundle: true,
    platform: "browser",
    format: "iife",
    globalName: "__LunaRuntime",
    target: "es2018",
    write: false,
  });
  const ctx = vm.createContext({
    console: { log() {}, warn() {}, error() {}, info() {} },
    setTimeout,
    clearTimeout,
    fetch: async () => ({
      status: 200,
      headers: { "content-type": "application/json" },
      body: "{}",
    }),
  });
  vm.runInContext(polyfills, ctx);
  vm.runInContext(built.outputFiles[0].text, ctx);
  return { ctx, createLunaProvider: ctx.__LunaRuntime.createLunaProvider };
}

test("URLShim normalizes hash and pathname like WHATWG URL", async () => {
  const { ctx } = await loadRuntime();
  const u = new ctx.URL("https://example.com/path/");
  u.hash = "cinemetaMeta=%7B%22imdbId%22%3A%22tt123%22%7D";
  assert.equal(
    u.href,
    "https://example.com/path/#cinemetaMeta=%7B%22imdbId%22%3A%22tt123%22%7D",
  );
  u.hash = "";
  assert.equal(u.href, "https://example.com/path/");
  u.pathname = "movies/123";
  assert.equal(u.pathname, "/movies/123");
});

test("getDetail deduplicates multi-quality series episodes and merges streams", async () => {
  const { createLunaProvider } = await loadRuntime();
  const streamCalls = [];
  const provider = createLunaProvider({
    meta: { display_name: "TestSeries", value: "testSeries", version: "1.0", type: "global" },
    logoUrl: "",
    defaultBaseUrl: "https://example.com",
    urlsFallback: {},
    catalogMod: { catalog: [{ title: "Home", filter: "/home" }] },
    postsMod: {
      getPosts: async () => [
        { title: "Download Show", link: "/show", image: "https://example.com/a.jpg" },
        { title: "Download Show", link: "/show", image: "https://example.com/a.jpg" },
      ],
    },
    metaMod: {
      getMeta: async () => ({
        title: "Download Dexter: Resurrection",
        image: "https://example.com/bg.jpg",
        poster: "https://example.com/poster.jpg",
        synopsis: "Desc 2026",
        imdbId: "tt1234567",
        type: "series",
        linkList: [
          {
            title: "Season 2 480p",
            quality: "480p",
            directLinks: [
              { title: "Episode 1", link: "ep1-480", type: "series" },
              { title: "Episode 2", link: "ep2-480", type: "series" },
            ],
          },
          {
            title: "Season 2 720p",
            quality: "720p",
            directLinks: [
              { title: "Episode 1 - Risky Business 1.2 GB", link: "ep1-720", type: "series" },
              { title: "Episode 2 - Fallen 1.4 GB", link: "ep2-720", type: "series" },
            ],
          },
          {
            title: "Season 2 1080p",
            quality: "1080p",
            directLinks: [
              { title: "Episode 1", link: "ep1-1080", type: "series" },
              { title: "Episode 2", link: "ep2-1080", type: "series" },
            ],
          },
        ],
      }),
    },
    streamMod: {
      getStream: async ({ link }) => {
        streamCalls.push(link);
        if (link === "ep1-480") {
          return [{ server: "Mirror", link: "https://cdn.example.com/ep1-480.mp4", type: "mp4", quality: "480" }];
        }
        if (link === "ep1-720") {
          return [{ server: "HLS", link: "https://cdn.example.com/ep1-720.m3u8", type: "m3u8", quality: "720" }];
        }
        return [
          { server: "HD", link: "https://cdn.example.com/ep1-1080.mp4", type: "mp4", quality: "1080" },
          { server: "Slow", link: "https://video.googleusercontent.com/ep1.mp4", type: "mp4", quality: "1080" },
        ];
      },
    },
  });

  const home = await provider.getHome();
  assert.equal(home[0].items.length, 1);
  assert.equal(home[0].items[0].title, "Show");

  const detail = await provider.getDetail("/show");
  assert.equal(detail.title, "Dexter: Resurrection");
  assert.equal(detail.episodes.length, 2);
  assert.equal(detail.episodes[0].season, 2);
  assert.equal(detail.episodes[0].number, 1);
  assert.equal(detail.episodes[0].title, "Episode 1 - Risky Business");
  assert.equal(detail.episodes[1].title, "Episode 2 - Fallen");

  const sources = await provider.getVideoSources(detail.episodes[0].url);
  assert.deepEqual(streamCalls.sort(), ["ep1-1080", "ep1-480", "ep1-720"]);
  assert.equal(sources.length, 4);
  // HLS sorted first, then 1080p MP4, then 480p MP4, then googleusercontent last.
  assert.equal(sources[0].container, "hls");
  assert.equal(sources[1].quality, "1080p");
  assert.equal(sources[2].quality, "480p");
  assert.match(sources[3].url, /googleusercontent/);
});

test("getDetail merges multi-quality movie links while keeping multi-part movies separate", async () => {
  const { createLunaProvider } = await loadRuntime();
  const provider = createLunaProvider({
    meta: { display_name: "TestMovie", value: "testMovie", version: "1.0", type: "global" },
    logoUrl: "",
    defaultBaseUrl: "https://example.com",
    urlsFallback: {},
    catalogMod: { catalog: [] },
    postsMod: {},
    metaMod: {
      getMeta: async () => ({
        title: "Sample Film (2026)",
        image: "",
        synopsis: "",
        imdbId: "",
        type: "movie",
        linkList: [
          { title: "480p", directLinks: [{ title: "480p", link: "m-480", type: "movie" }] },
          { title: "1080p", directLinks: [{ title: "1080p", link: "m-1080", type: "movie" }] },
        ],
      }),
    },
    streamMod: {
      getStream: async ({ link }) => [
        { server: "S", link: `https://cdn.example.com/${link}.mp4`, type: "mp4" },
      ],
    },
  });

  const detail = await provider.getDetail("/film");
  assert.equal(detail.episodes.length, 1);
  const sources = await provider.getVideoSources(detail.episodes[0].url);
  assert.equal(sources.length, 2);

  const partProvider = createLunaProvider({
    meta: { display_name: "PartMovie", value: "partMovie", version: "1.0", type: "global" },
    logoUrl: "",
    defaultBaseUrl: "https://example.com",
    urlsFallback: {},
    catalogMod: { catalog: [] },
    postsMod: {},
    metaMod: {
      getMeta: async () => ({
        title: "Epic Film",
        image: "",
        synopsis: "",
        imdbId: "",
        type: "movie",
        linkList: [
          {
            title: "Parts",
            directLinks: [
              { title: "Part 1", link: "p1", type: "movie" },
              { title: "Part 2", link: "p2", type: "movie" },
            ],
          },
        ],
      }),
    },
    streamMod: { getStream: async () => [] },
  });
  const partDetail = await partProvider.getDetail("/epic");
  assert.equal(partDetail.episodes.length, 2);
});
