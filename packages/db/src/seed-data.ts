// Demo data for `pnpm db:seed` (DB.md section 8). Fictional florist, no real people.
// Every row has a fixed UUID so the seed can upsert and run any number of times.
// Times are relative to `now`, so posts stay inside the 30-day polling window.

import type {
  CommentStatus,
  Intent,
  KbRuleType,
  LeadStatus,
  OrderSource,
  OrderStatus,
  Script,
  VariantAttribute,
} from "./generated/prisma/enums.ts";
import { buildAliasesNormalized, normalizeText } from "./normalize.ts";

const TABLE_CODES = {
  business: "0001",
  user: "0002",
  product: "0003",
  variant: "0004",
  zone: "0005",
  promotion: "0006",
  kbRule: "0007",
  post: "0008",
  comment: "0009",
  analysis: "000a",
  lead: "000b",
  order: "000c",
  orderItem: "000d",
  instagramAccount: "000e",
  reply: "000f",
} as const;

/** Fixed UUID in v7 layout: one prefix per table, the row number at the end. */
export function seedId(table: keyof typeof TABLE_CODES, n: number): string {
  return `0193c0de-${TABLE_CODES[table]}-7000-8000-${n.toString(16).padStart(12, "0")}`;
}

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

export const BUSINESS_ID = seedId("business", 1);
export const DEMO_TESTER = "demo_tester";

export function buildSeedData(now: Date) {
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const businessId = BUSINESS_ID;

  const business = {
    id: businessId,
    name: "Цвеќарница Демо",
    slug: "demo",
    tone: "formal" as const,
    automationLevel: 1,
    privateRepliesEnabled: true,
    testAccounts: [DEMO_TESTER],
  };

  // Not a real account. The seed adds the encrypted token.
  const instagramAccount = {
    id: seedId("instagramAccount", 1),
    businessId,
    igUserId: "demo_ig_business",
    username: "cvekarnica_demo",
    status: "active" as const,
    tokenRefreshedAt: now,
    tokenExpiresAt: new Date(now.getTime() + 60 * DAY),
  };

  const users = [
    {
      id: seedId("user", 1),
      businessId,
      email: "owner@demo.local",
      name: "Демо Сопственик",
      role: "owner" as const,
    },
    {
      id: seedId("user", 2),
      businessId,
      email: "employee@demo.local",
      name: "Демо Вработен",
      role: "employee" as const,
    },
  ];

  type ProductSeed = {
    n: number;
    name: string;
    description: string;
    price: number;
    stock: number;
    aliases: string[];
    variants: {
      attribute: VariantAttribute;
      value: string;
      aliases: string[];
      priceDelta: number;
    }[];
  };

  const productSeeds: ProductSeed[] = [
    {
      n: 1,
      name: "Букет 15 рози",
      description: "Букет од 15 свежи рози, завиткан во хартија.",
      price: 1080,
      stock: 20,
      aliases: ["букет", "buket", "рози", "ruzi", "rozi", "15 рози", "15 rozi"],
      variants: [
        { attribute: "color", value: "црвени", aliases: ["crveni", "crveno"], priceDelta: 0 },
        { attribute: "color", value: "бели", aliases: ["beli", "belo"], priceDelta: 0 },
        { attribute: "color", value: "розови", aliases: ["rozovi", "rozovo"], priceDelta: 0 },
      ],
    },
    {
      n: 2,
      name: "Букет 25 рози",
      description: "Голем букет од 25 рози.",
      price: 1680,
      stock: 10,
      aliases: ["голем букет", "golem buket", "25 рози", "25 rozi"],
      variants: [
        { attribute: "color", value: "црвени", aliases: ["crveni"], priceDelta: 0 },
        { attribute: "color", value: "бели", aliases: ["beli"], priceDelta: 0 },
      ],
    },
    {
      n: 3,
      name: "Кутија со рози",
      description: "Рози во кадифена кутија.",
      price: 1450,
      stock: 8,
      aliases: ["кутија", "kutija", "kutija so rozi", "flower box"],
      variants: [
        { attribute: "size", value: "мала", aliases: ["mala"], priceDelta: 0 },
        { attribute: "size", value: "голема", aliases: ["golema"], priceDelta: 600 },
      ],
    },
    {
      n: 4,
      name: "Бели лилјани",
      description: "Букет од 5 бели лилјани.",
      price: 890,
      stock: 12,
      aliases: ["лилјани", "liljani", "lilii", "лилии"],
      variants: [],
    },
    {
      n: 5,
      name: "Букет тулипани",
      description: "Букет од 11 тулипани.",
      price: 750,
      stock: 25,
      aliases: ["тулипани", "tulipani", "лалиња", "lalinja"],
      variants: [
        { attribute: "color", value: "црвени", aliases: ["crveni"], priceDelta: 0 },
        { attribute: "color", value: "розови", aliases: ["rozovi"], priceDelta: 0 },
      ],
    },
    {
      n: 6,
      name: "Орхидеја во саксија",
      description: "Бела орхидеја во керамичка саксија.",
      price: 1200,
      stock: 6,
      aliases: ["орхидеја", "orhideja", "orhidea", "саксија", "saksija"],
      variants: [
        { attribute: "size", value: "мала", aliases: ["mala"], priceDelta: 0 },
        { attribute: "size", value: "голема", aliases: ["golema"], priceDelta: 400 },
      ],
    },
    {
      n: 7,
      name: "Аранжман за роденден",
      description: "Мешан аранжман со сезонско цвеќе.",
      price: 1900,
      stock: 5,
      aliases: ["аранжман", "aranzman", "роденден", "rodenden"],
      variants: [],
    },
    {
      n: 8,
      name: "Мече со рози",
      description: "Мало плишано мече со три рози.",
      price: 650,
      stock: 15,
      aliases: ["мече", "mece", "meche", "плишано", "plisano"],
      variants: [],
    },
  ];

  const products = productSeeds.map((p) => ({
    id: seedId("product", p.n),
    businessId,
    name: p.name,
    description: p.description,
    price: p.price,
    stock: p.stock,
    aliases: p.aliases,
    aliasesNormalized: buildAliasesNormalized(p.name, p.aliases),
    archivedAt: null,
  }));

  let variantNumber = 0;
  const variants = productSeeds.flatMap((p) =>
    p.variants.map((v) => ({
      id: seedId("variant", ++variantNumber),
      businessId,
      productId: seedId("product", p.n),
      attribute: v.attribute,
      value: v.value,
      aliases: v.aliases,
      priceDelta: v.priceDelta,
      stock: null,
    })),
  );

  const zoneSeeds = [
    { city: "Скопје", price: 100, deliveryTime: "истиот ден" },
    { city: "Куманово", price: 150, deliveryTime: "истиот ден" },
    { city: "Тетово", price: 200, deliveryTime: "следниот ден" },
    { city: "Битола", price: 250, deliveryTime: "следниот ден" },
    { city: "Охрид", price: 250, deliveryTime: "следниот ден" },
  ];
  const deliveryZones = zoneSeeds.map((z, i) => ({
    id: seedId("zone", i + 1),
    businessId,
    city: z.city,
    cityNormalized: normalizeText(z.city),
    price: z.price,
    deliveryTime: z.deliveryTime,
  }));

  const promotions = [
    {
      id: seedId("promotion", 1),
      businessId,
      productId: seedId("product", 5),
      title: "10% попуст на тулипани",
      discountPercent: 10,
      discountAmount: null,
      startsAt: ago(7 * DAY),
      endsAt: new Date(now.getTime() + 30 * DAY),
    },
  ];

  const kbRules: {
    id: string;
    businessId: string;
    type: KbRuleType;
    topic: string;
    answer: string | null;
  }[] = [
    {
      id: seedId("kbRule", 1),
      businessId,
      type: "faq",
      topic: "Како се плаќа?",
      answer: "Плаќањето е во готово при достава.",
    },
    {
      id: seedId("kbRule", 2),
      businessId,
      type: "faq",
      topic: "Дали доставувате во недела?",
      answer: "Да, доставуваме секој ден од 9 до 20 часот.",
    },
    { id: seedId("kbRule", 3), businessId, type: "never_auto", topic: "рекламации", answer: null },
    { id: seedId("kbRule", 4), businessId, type: "never_auto", topic: "враќање", answer: null },
  ];

  const posts = [
    { n: 1, productN: 1, caption: "Букет 15 рози за секоја пригода. 1.080 ден.", days: 10 },
    { n: 2, productN: 5, caption: "Тулипани со 10% попуст оваа недела.", days: 5 },
    { n: 3, productN: 6, caption: "Орхидеја во саксија, подарок што трае.", days: 2 },
  ].map((p) => ({
    id: seedId("post", p.n),
    businessId,
    productId: seedId("product", p.productN),
    caption: p.caption,
    status: "published" as const,
    publishedAt: ago(p.days * DAY),
    igMediaId: `demo_media_${p.n}`,
  }));

  type CommentSeed = {
    post: number;
    user: string;
    text: string;
    status: CommentStatus;
    intent: Intent;
    script: Script;
    product: number | null;
    variant: string | null;
    city: string | null;
    confidence: number;
    needsHuman: boolean;
    reason: string | null;
    reply: string | null;
  };

  const commentSeeds: CommentSeed[] = [
    {
      post: 1,
      user: DEMO_TESTER,
      text: "kolku cini buketot so crveni ruzi do kumanovo?",
      status: "analyzed",
      intent: "price",
      script: "latin",
      product: 1,
      variant: "црвени",
      city: "Куманово",
      confidence: 0.92,
      needsHuman: false,
      reason: null,
      reply:
        "Здраво! Букет 15 рози е 1.080 ден. Доставата до Куманово е 150 ден., истиот ден. Нарачајте преку линкот во профилот.",
    },
    {
      post: 1,
      user: "demo_kupuvac_1",
      text: "Колку чини букетот со 15 рози?",
      status: "replied",
      intent: "price",
      script: "cyrillic",
      product: 1,
      variant: null,
      city: null,
      confidence: 0.95,
      needsHuman: false,
      reason: null,
      reply: "Здраво! Букет 15 рози е 1.080 ден. Нарачајте преку линкот во профилот.",
    },
    {
      post: 1,
      user: "demo_kupuvac_2",
      text: "imate li zolti rozi?",
      status: "waiting_human",
      intent: "availability",
      script: "latin",
      product: 1,
      variant: null,
      city: null,
      confidence: 0.6,
      needsHuman: true,
      reason: "variant not in knowledge base",
      reply: null,
    },
    {
      post: 1,
      user: "demo_kupuvac_3",
      text: "Прекрасно! 😍",
      status: "analyzed",
      intent: "praise",
      script: "cyrillic",
      product: null,
      variant: null,
      city: null,
      confidence: 0.97,
      needsHuman: false,
      reason: null,
      reply: "Ви благодариме!",
    },
    {
      post: 1,
      user: "demo_kupuvac_4",
      text: "dostava do bitola kolku e?",
      status: "replied",
      intent: "delivery",
      script: "latin",
      product: null,
      variant: null,
      city: "Битола",
      confidence: 0.9,
      needsHuman: false,
      reason: null,
      reply: "Здраво! Доставата до Битола е 250 ден., следниот ден.",
    },
    {
      post: 1,
      user: "demo_kupuvac_5",
      text: "Сакам да нарачам бели рози за Скопје",
      status: "analyzed",
      intent: "order",
      script: "cyrillic",
      product: 1,
      variant: "бели",
      city: "Скопје",
      confidence: 0.91,
      needsHuman: false,
      reason: null,
      reply:
        "Здраво! Нарачајте преку линкот во профилот. Доставата до Скопје е 100 ден., истиот ден.",
    },
    {
      post: 1,
      user: "demo_kupuvac_6",
      text: "Минатиот пат цвеќето пристигна свенато.",
      status: "waiting_human",
      intent: "complaint",
      script: "cyrillic",
      product: null,
      variant: null,
      city: null,
      confidence: 0.94,
      needsHuman: true,
      reason: "complaint",
      reply: null,
    },
    {
      post: 1,
      user: "demo_spam_1",
      text: "follow me for free followers!!!",
      status: "hidden",
      intent: "spam",
      script: "latin",
      product: null,
      variant: null,
      city: null,
      confidence: 0.98,
      needsHuman: false,
      reason: null,
      reply: null,
    },
    {
      post: 2,
      user: "demo_kupuvac_7",
      text: "kolku se tulipanite so popust?",
      status: "analyzed",
      intent: "price",
      script: "latin",
      product: 5,
      variant: null,
      city: null,
      confidence: 0.88,
      needsHuman: false,
      reason: null,
      reply:
        "Здраво! Букет тулипани е 750 ден., сега со 10% попуст. Нарачајте преку линкот во профилот.",
    },
    {
      post: 2,
      user: "demo_kupuvac_8",
      text: "Дали има розови тулипани?",
      status: "replied",
      intent: "availability",
      script: "cyrillic",
      product: 5,
      variant: "розови",
      city: null,
      confidence: 0.9,
      needsHuman: false,
      reason: null,
      reply: "Здраво! Да, имаме розови тулипани. Нарачајте преку линкот во профилот.",
    },
    {
      post: 2,
      user: "demo_kupuvac_9",
      text: "dali dostavuvate vo tetovo?",
      status: "analyzed",
      intent: "delivery",
      script: "latin",
      product: null,
      variant: null,
      city: "Тетово",
      confidence: 0.89,
      needsHuman: false,
      reason: null,
      reply: "Здраво! Да, доставата до Тетово е 200 ден., следниот ден.",
    },
    {
      post: 2,
      user: "demo_kupuvac_10",
      text: "Убави се!",
      status: "ignored",
      intent: "praise",
      script: "cyrillic",
      product: null,
      variant: null,
      city: null,
      confidence: 0.96,
      needsHuman: false,
      reason: null,
      reply: "Ви благодариме!",
    },
    {
      post: 2,
      user: "demo_kupuvac_11",
      text: "kako se plakja?",
      status: "analyzed",
      intent: "other",
      script: "latin",
      product: null,
      variant: null,
      city: null,
      confidence: 0.86,
      needsHuman: false,
      reason: null,
      reply: "Здраво! Плаќањето е во готово при достава.",
    },
    {
      post: 2,
      user: "demo_kupuvac_12",
      text: "Сакам да вратам нарачка",
      status: "waiting_human",
      intent: "complaint",
      script: "cyrillic",
      product: null,
      variant: null,
      city: null,
      confidence: 0.9,
      needsHuman: true,
      reason: "never_auto topic",
      reply: null,
    },
    {
      post: 3,
      user: "demo_kupuvac_13",
      text: "kolku e golemata orhideja?",
      status: "analyzed",
      intent: "price",
      script: "latin",
      product: 6,
      variant: "голема",
      city: null,
      confidence: 0.9,
      needsHuman: false,
      reason: null,
      reply: "Здраво! Голема орхидеја во саксија е 1.600 ден. Нарачајте преку линкот во профилот.",
    },
    {
      post: 3,
      user: "demo_kupuvac_14",
      text: "Колку е доставата до Охрид?",
      status: "replied",
      intent: "delivery",
      script: "cyrillic",
      product: null,
      variant: null,
      city: "Охрид",
      confidence: 0.93,
      needsHuman: false,
      reason: null,
      reply: "Здраво! Доставата до Охрид е 250 ден., следниот ден.",
    },
    {
      post: 3,
      user: "demo_kupuvac_15",
      text: "dostavuvate li vo strumica?",
      status: "waiting_human",
      intent: "delivery",
      script: "latin",
      product: null,
      variant: null,
      city: null,
      confidence: 0.7,
      needsHuman: true,
      reason: "city not in delivery zones",
      reply: null,
    },
    {
      post: 3,
      user: "demo_kupuvac_16",
      text: "Сакам една мала орхидеја",
      status: "analyzed",
      intent: "order",
      script: "cyrillic",
      product: 6,
      variant: "мала",
      city: null,
      confidence: 0.89,
      needsHuman: false,
      reason: null,
      reply: "Здраво! Мала орхидеја во саксија е 1.200 ден. Нарачајте преку линкот во профилот.",
    },
    {
      post: 3,
      user: "demo_kupuvac_17",
      text: "super e",
      status: "analyzed",
      intent: "praise",
      script: "latin",
      product: null,
      variant: null,
      city: null,
      confidence: 0.95,
      needsHuman: false,
      reason: null,
      reply: "Ви благодариме!",
    },
    {
      post: 3,
      user: "demo_kupuvac_18",
      text: "Кога ќе имате нови саксии?",
      status: "waiting_human",
      intent: "other",
      script: "cyrillic",
      product: null,
      variant: null,
      city: null,
      confidence: 0.55,
      needsHuman: true,
      reason: "missing data",
      reply: null,
    },
  ];

  const comments = commentSeeds.map((c, i) => ({
    id: seedId("comment", i + 1),
    businessId,
    postId: seedId("post", c.post),
    igCommentId: `demo_comment_${i + 1}`,
    igUserId: `demo_ig_user_${c.user}`,
    username: c.user,
    text: c.text,
    igCreatedAt: ago((20 - i) * 3 * HOUR),
    status: c.status,
  }));

  const commentAnalyses = commentSeeds.map((c, i) => ({
    id: seedId("analysis", i + 1),
    businessId,
    commentId: seedId("comment", i + 1),
    intent: c.intent,
    script: c.script,
    productId: c.product === null ? null : seedId("product", c.product),
    variant: c.variant,
    city: c.city,
    confidence: c.confidence,
    needsHuman: c.needsHuman,
    reason: c.reason,
    suggestedReply: c.reply,
    promptVersion: "comment-analysis@seed",
    aiCallId: null,
  }));

  const replies = commentSeeds.flatMap((c, i) =>
    c.status === "replied" || c.status === "hidden"
      ? [
          {
            id: seedId("reply", i + 1),
            businessId,
            commentId: seedId("comment", i + 1),
            kind: c.status === "hidden" ? ("hide" as const) : ("public_reply" as const),
            mode: "manual" as const,
            text: c.status === "hidden" ? null : c.reply,
            sentByUserId: seedId("user", 2),
            status: "sent" as const,
            igReplyId: c.status === "hidden" ? null : `demo_reply_${i + 1}`,
            error: null,
            sentAt: new Date(comments[i]!.igCreatedAt.getTime() + HOUR),
          },
        ]
      : [],
  );

  const leadSeeds: { comment: number; status: LeadStatus; privateReply: boolean }[] = [
    { comment: 1, status: "ordered", privateReply: true },
    { comment: 2, status: "contacted", privateReply: false },
    { comment: 6, status: "ordered", privateReply: false },
    { comment: 9, status: "ordered", privateReply: false },
  ];
  const leads = [
    ...leadSeeds.map((l, i) => {
      const c = commentSeeds[l.comment - 1]!;
      return {
        id: seedId("lead", i + 1),
        businessId,
        igScopedUserId: `demo_ig_user_${c.user}`,
        username: c.user,
        firstCommentId: seedId("comment", l.comment),
        firstPostId: seedId("post", c.post),
        status: l.status,
        privateReplySentAt: l.privateReply ? ago(2 * HOUR) : null,
      };
    }),
    // A lead that came only from the order page, with no Instagram comment.
    {
      id: seedId("lead", 5),
      businessId,
      igScopedUserId: null,
      username: "demo_kupuvac_web",
      firstCommentId: null,
      firstPostId: null,
      status: "ordered" as LeadStatus,
      privateReplySentAt: null,
    },
  ];

  const variantId = (productN: number, value: string) =>
    variants.find((v) => v.productId === seedId("product", productN) && v.value === value)!;
  const zone = (city: string) => deliveryZones.find((z) => z.city === city)!;
  const product = (n: number) => products.find((p) => p.id === seedId("product", n))!;

  type OrderSeed = {
    lead: number;
    post: number | null;
    source: OrderSource;
    status: OrderStatus;
    city: string;
    customerName: string;
    phone: string;
    address: string;
    deliveryDay: string;
    items: { product: number; variant: string | null; quantity: number }[];
    discountPercent: number;
    daysAgo: number;
  };

  const orderSeeds: OrderSeed[] = [
    {
      lead: 1,
      post: 1,
      source: "dm",
      status: "new",
      city: "Куманово",
      customerName: "Демо Купувач Еден",
      phone: "070 000 001",
      address: "ул. Демо 1",
      deliveryDay: "сабота",
      items: [{ product: 1, variant: "црвени", quantity: 1 }],
      discountPercent: 0,
      daysAgo: 0,
    },
    {
      lead: 3,
      post: 1,
      source: "order_page",
      status: "confirmed",
      city: "Скопје",
      customerName: "Демо Купувач Два",
      phone: "070 000 002",
      address: "ул. Демо 2",
      deliveryDay: "петок",
      items: [
        { product: 1, variant: "бели", quantity: 1 },
        { product: 8, variant: null, quantity: 1 },
      ],
      discountPercent: 0,
      daysAgo: 1,
    },
    {
      lead: 4,
      post: 2,
      source: "order_page",
      status: "shipped",
      city: "Тетово",
      customerName: "Демо Купувач Три",
      phone: "070 000 003",
      address: "ул. Демо 3",
      deliveryDay: "четврток",
      items: [{ product: 5, variant: "црвени", quantity: 2 }],
      discountPercent: 10,
      daysAgo: 2,
    },
    {
      lead: 5,
      post: null,
      source: "order_page",
      status: "paid",
      city: "Охрид",
      customerName: "Демо Купувач Четири",
      phone: "070 000 004",
      address: "ул. Демо 4",
      deliveryDay: "среда",
      items: [{ product: 7, variant: null, quantity: 1 }],
      discountPercent: 0,
      daysAgo: 4,
    },
  ];

  let itemNumber = 0;
  const orderItems: {
    id: string;
    businessId: string;
    orderId: string;
    productId: string;
    variantId: string | null;
    productName: string;
    variantValue: string | null;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }[] = [];

  const orders = orderSeeds.map((o, i) => {
    const orderId = seedId("order", i + 1);
    const created = ago(o.daysAgo * DAY + HOUR);
    let subtotal = 0;
    for (const item of o.items) {
      const p = product(item.product);
      const v = item.variant === null ? null : variantId(item.product, item.variant);
      const unitPrice = p.price + (v?.priceDelta ?? 0);
      const lineTotal = unitPrice * item.quantity;
      subtotal += lineTotal;
      orderItems.push({
        id: seedId("orderItem", ++itemNumber),
        businessId,
        orderId,
        productId: p.id,
        variantId: v?.id ?? null,
        productName: p.name,
        variantValue: v?.value ?? null,
        quantity: item.quantity,
        unitPrice,
        lineTotal,
      });
    }
    const discount = Math.round((subtotal * o.discountPercent) / 100);
    const z = zone(o.city);
    const reached = (s: OrderStatus) => {
      const order: OrderStatus[] = ["new", "confirmed", "shipped", "paid"];
      return order.indexOf(o.status) >= order.indexOf(s) ? created : null;
    };
    const lead = leads[o.lead - 1]!;
    return {
      id: orderId,
      businessId,
      leadId: lead.id,
      postId: o.post === null ? null : seedId("post", o.post),
      source: o.source,
      status: o.status,
      customerName: o.customerName,
      phone: o.phone,
      city: o.city,
      address: o.address,
      deliveryDay: o.deliveryDay,
      igUsername: lead.username,
      deliveryZoneId: z.id,
      subtotal,
      discount,
      deliveryPrice: z.price,
      total: subtotal - discount + z.price,
      confirmedAt: reached("confirmed"),
      shippedAt: reached("shipped"),
      paidAt: reached("paid"),
      cancelledAt: null,
    };
  });

  return {
    business,
    instagramAccount,
    users,
    products,
    variants,
    deliveryZones,
    promotions,
    kbRules,
    posts,
    comments,
    commentAnalyses,
    replies,
    leads,
    orders,
    orderItems,
  };
}

export type SeedData = ReturnType<typeof buildSeedData>;
