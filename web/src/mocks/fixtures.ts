import type { ChatMessage, Item, MergeSession } from "@latent/contracts";

const kyotoImg =
  "https://images.unsplash.com/photo-1493976040374-85c8e12f0c0e?auto=format&fit=crop&w=800&q=80";
const foodImg =
  "https://images.unsplash.com/photo-1542051842857-cb612a22620c?auto=format&fit=crop&w=800&q=80";
const videoImg =
  "https://images.unsplash.com/photo-1528360983277-13d401cdc186?auto=format&fit=crop&w=800&q=80";
const frame2 =
  "https://images.unsplash.com/photo-1616422285623-11fb266e77ad?auto=format&fit=crop&w=300&h=180&q=80";
const frame3 =
  "https://images.unsplash.com/photo-1582555172866-f73bb12a2ab3?auto=format&fit=crop&w=300&h=180&q=80";

export const fixtureItems: Item[] = [
  {
    id: "item-pending",
    title: "正在解析...",
    status: "pending",
    url: "https://www.xiaohongshu.com/explore/pending",
    created_at: new Date().toISOString(),
    is_new_today: true,
    media: [],
    keyframes: [],
    blocks: [],
    topic_ids: [],
    tags: [],
    missing: [],
    link_status: "unknown",
    topic_classification_status: "pending",
  },
  {
    id: "item-kyoto",
    title: "2024京都赏枫绝佳路线，避开人群小众秘境",
    status: "ready",
    url: "https://www.xiaohongshu.com/explore/kyoto-maple",
    created_at: new Date().toISOString(),
    is_new_today: true,
    media_type: "image",
    media: [
      { index: 0, url: kyotoImg, type: "image" },
      { index: 1, url: foodImg, type: "image" },
    ],
    keyframes: [],
    blocks: [],
    topic_ids: ["topic_travel"],
    topic_classification_status: "ready",
    topic_classification_confidence: 0.95,
    tags: [],
    missing: [],
    link_status: "ok",
    snapshot_completeness: 1,
    text_snapshot: `秋天的京都真的是绝美，但著名景点如清水寺、岚山往往人满为患。这次分享一条我私藏的小众赏枫路线，能让你安静地欣赏红叶。

路线推荐：
• 真如堂：免费且人少的宝藏寺庙，红叶季美得像一幅画。
• 金戒光明寺：离真如堂很近，庭院设计精巧。
• 圆光寺：虽然现在人也多了一些，但十牛之庭的红叶依然值得一看。

美食推荐：逛完可以在附近找一家传统的豆腐料理，暖胃又舒服。`,
  },
  {
    id: "item-kaiseki",
    title: "京都米其林三星怀石料理探店",
    status: "partial",
    url: "https://www.xiaohongshu.com/explore/kaiseki",
    created_at: new Date(Date.now() - 10 * 60_000).toISOString(),
    is_new_today: false,
    media_type: "image",
    media: [{ index: 0, url: foodImg, type: "image" }],
    keyframes: [],
    blocks: [],
    topic_ids: ["topic_food"],
    topic_classification_status: "ready",
    topic_classification_confidence: 0.88,
    tags: [],
    missing: ["summary"],
    link_status: "ok",
    snapshot_completeness: 0.5,
    text_snapshot: "预约困难，季节菜单以本地食材为主……",
  },
  {
    id: "item-failed",
    title: "https://v.douyin.com/xyz123/",
    status: "failed",
    url: "https://v.douyin.com/xyz123/",
    created_at: new Date(Date.now() - 30 * 60_000).toISOString(),
    is_new_today: false,
    media: [],
    keyframes: [],
    blocks: [],
    topic_ids: [],
    topic_classification_status: "failed",
    topic_classification_error: "LLM_NOT_CONFIGURED",
    tags: [],
    missing: ["summary", "keyframes", "transcript_blocks"],
    link_status: "expired",
  },
  {
    id: "item-usj",
    title: "大阪环球影城全攻略，马里奥园区免排队",
    status: "ready",
    url: "https://v.douyin.com/usj-guide",
    created_at: new Date(Date.now() - 3 * 24 * 60 * 60_000).toISOString(),
    is_new_today: false,
    pinned_topic_id: "topic_travel",
    topic_ids: ["topic_travel"],
    topic_classification_status: "ready",
    topic_classification_confidence: 0.92,
    media_type: "video",
    media: [{ index: 0, url: videoImg, type: "video" }],
    missing: [],
    link_status: "ok",
    snapshot_completeness: 1,
    summary:
      "视频详细介绍了 USJ 超级任天堂世界（马里奥园区）的入园攻略。核心建议包括提前购买快速通行券或开园前尽早排队领取整理券。游玩项目推荐了马里奥赛车和耀西冒险。",
    keyframes: [
      { url: videoImg, timestamp_ms: 15_000 },
      { url: frame2, timestamp_ms: 28_000 },
      { url: frame3, timestamp_ms: 72_000 },
    ],
    blocks: [
      {
        block_id: "blk-1",
        text: "大家来 USJ 最想去的肯定是马里奥园区对吧",
        timestamp_ms: 15_000,
      },
      {
        block_id: "blk-2",
        text: "如果没有买到快速通行券，一定要在开园前就来排队，第一时间冲去拿整理券",
        timestamp_ms: 28_000,
      },
      {
        block_id: "blk-3",
        text: "马里奥赛车真的非常身临其境，强烈推荐大家体验",
        timestamp_ms: 72_000,
      },
    ],
    tags: [],
  },
];

export const fixtureChatMessages: ChatMessage[] = [
  {
    id: "msg-1",
    role: "user",
    content: "这条路线如果安排在下午半天，时间够吗？",
    created_at: new Date().toISOString(),
  },
  {
    id: "msg-2",
    role: "assistant",
    content:
      "如果安排在下午半天，时间是足够的。这三个寺庙距离非常近，步行即可串联。建议你下午 1:30 左右到达，傍晚 4:30 左右结束，刚好可以在附近吃个晚餐。",
    created_at: new Date().toISOString(),
    citations: [
      { item_id: "item-kyoto", block_id: "body-1" },
      { item_id: "item-kyoto", block_id: "body-2" },
      { item_id: "item-kyoto", block_id: "body-3" },
    ],
  },
];

export const fixtureMergeSession: MergeSession = {
  id: "merge-1",
  item_ids: ["item-kyoto", "item-kaiseki", "item-usj"],
  warnings: undefined,
  draft: {
    title: "京都寺庙、怀石和环球影城",
    sections: [
      {
        kind: "theme",
        heading: "主题",
        body: "三条材料都在关西，但它们不是同一件事：寺庙、一餐饭，和一座乐园。",
        item_ids: ["item-kyoto", "item-kaiseki", "item-usj"],
      },
      {
        kind: "commonality",
        heading: "共同点",
        body: "都适合作为一次出门前的对照，而不是直接排进某一天。",
        item_ids: ["item-kyoto", "item-kaiseki", "item-usj"],
      },
      {
        kind: "difference",
        heading: "差异",
        body: "寺庙要的是慢慢走，怀石要提前订，环球影城则是另一套节奏。",
        item_ids: ["item-kyoto", "item-kaiseki", "item-usj"],
      },
      {
        kind: "action",
        heading: "可以接着做",
        body: "先决定这趟更想看寺庙还是去乐园，再回头补那一餐要不要留下。",
        item_ids: ["item-kyoto", "item-kaiseki", "item-usj"],
      },
    ],
  },
};

export function getItemById(id: string): Item | undefined {
  return fixtureItems.find((i) => i.id === id);
}
