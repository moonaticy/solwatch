/**
 * 熔城赏金（Tau Fornax：终绽休息室 / 万生巢 90-BF / 长者锈园）官方简中离线兜底表
 *
 * 数据真源：DE 官方 PC 掉落表（id="tauRewards"）+ calamity-inc/warframe-languages-bin-data (senpai/en.json -> senpai/zh.json)（同步日期：2026-12-31）
 * 覆盖范围：12 张枢纽掉落表（3 枢纽 × Tier A–D，17 种掉落物 100% 官中）+ 52 条 TauMafiaBounties/Challenge_* 官中词条 + 52 条挑战路径精确映射
 * 归属分块：src/data/ -> vite.config.ts 自动划入长期缓存的 game-data chunk，零主包膨胀。
 * 更新方式：运行 node scripts/sync-static-fallbacks.mjs（或 npm run sync:fallbacks）一键同步。
 */

import type { BountyRewardRarity } from '../types/endgame'

export interface FornaxChallengeFallback {
  readonly nameKey: string
  readonly descKey: string
  readonly name: string
  readonly description: string
  readonly requiredCount?: number
}

export interface FornaxRewardFallbackEntry {
  readonly enName: string
  readonly zhName: string
  readonly count: number
  readonly rarity: BountyRewardRarity
  readonly chance: number
  readonly isHighlight: boolean
}

/** 熔城赏金核心稀缺高亮集合（仅 Brysko 三部件蓝图与阿耶精华） */
export const FORNAX_HIGHLIGHT_REWARD_ITEMS: ReadonlySet<string> = new Set([
  "Brysko 头部神经光元 蓝图",
  "Brysko 机体 蓝图",
  "Brysko 系统 蓝图",
  "阿耶精华",
])

/** 17 种熔城掉落物官方简中对照表（en.json -> key -> zh.json） */
export const FORNAX_REWARD_ITEM_ZH: Readonly<Record<string, string>> = {
  "Aya": "阿耶精华",
  "Ayatan Ayr Sculpture": "阿耶檀识 Ayr 塑像",
  "Ayatan Orta Sculpture": "阿耶檀识 Orta 塑像",
  "Ayatan Piv Sculpture": "阿耶檀识 Piv 塑像",
  "Brysko Chassis Blueprint": "Brysko 机体 蓝图",
  "Brysko Neuroptics Blueprint": "Brysko 头部神经光元 蓝图",
  "Brysko Systems Blueprint": "Brysko 系统 蓝图",
  "Chimeric Distillate": "嵌合蒸馏液",
  "Chips": "筹码",
  "Endo": "内融核心",
  "Fornax Alliance Ace Card": "熔城联盟 A 牌",
  "Fornax Alliance Jack Card": "熔城联盟 J 牌",
  "Fornax Alliance King Card": "熔城联盟 K 牌",
  "Fornax Alliance Queen Card": "熔城联盟 Q 牌",
  "Hydraulystic Fluid": "液压流体",
  "Lastbloom Signet": "终绽图章",
  "Universal Amniotika": "通用羊水",
}

/** 熔城三大枢纽 Tier A–D（12 张表）官方掉落池快照（已过滤末尾 270000X 筹码引导表） */
export const FORNAX_BOUNTY_REWARD_TABLES: Readonly<Record<string, readonly FornaxRewardFallbackEntry[]>> = {
  "/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/CasinoTierABountyRewards": [{"enName":"Endo","zhName":"内融核心","count":1500,"rarity":"uncommon","chance":21.05,"isHighlight":false},{"enName":"Lastbloom Signet","zhName":"终绽图章","count":10,"rarity":"uncommon","chance":21.05,"isHighlight":false},{"enName":"Fornax Alliance Jack Card","zhName":"熔城联盟 J 牌","count":4,"rarity":"uncommon","chance":15.79,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":50000,"rarity":"uncommon","chance":13.16,"isHighlight":false},{"enName":"Ayatan Ayr Sculpture","zhName":"阿耶檀识 Ayr 塑像","count":1,"rarity":"rare","chance":5.26,"isHighlight":false},{"enName":"Brysko Neuroptics Blueprint","zhName":"Brysko 头部神经光元 蓝图","count":1,"rarity":"uncommon","chance":13.16,"isHighlight":true},{"enName":"Chimeric Distillate","zhName":"嵌合蒸馏液","count":5,"rarity":"rare","chance":5.26,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":65000,"rarity":"rare","chance":5.26,"isHighlight":false}],
  "/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/CasinoTierBBountyRewards": [{"enName":"Endo","zhName":"内融核心","count":1800,"rarity":"uncommon","chance":21.05,"isHighlight":false},{"enName":"Lastbloom Signet","zhName":"终绽图章","count":15,"rarity":"uncommon","chance":21.05,"isHighlight":false},{"enName":"Fornax Alliance Queen Card","zhName":"熔城联盟 Q 牌","count":4,"rarity":"uncommon","chance":15.79,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":60000,"rarity":"uncommon","chance":13.16,"isHighlight":false},{"enName":"Ayatan Piv Sculpture","zhName":"阿耶檀识 Piv 塑像","count":1,"rarity":"rare","chance":5.26,"isHighlight":false},{"enName":"Brysko Neuroptics Blueprint","zhName":"Brysko 头部神经光元 蓝图","count":1,"rarity":"uncommon","chance":13.16,"isHighlight":true},{"enName":"Chimeric Distillate","zhName":"嵌合蒸馏液","count":10,"rarity":"rare","chance":5.26,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":75000,"rarity":"rare","chance":5.26,"isHighlight":false}],
  "/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/CasinoTierCBountyRewards": [{"enName":"Endo","zhName":"内融核心","count":2400,"rarity":"uncommon","chance":22.22,"isHighlight":false},{"enName":"Lastbloom Signet","zhName":"终绽图章","count":20,"rarity":"uncommon","chance":22.22,"isHighlight":false},{"enName":"Fornax Alliance King Card","zhName":"熔城联盟 K 牌","count":4,"rarity":"uncommon","chance":16.67,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":70000,"rarity":"uncommon","chance":13.89,"isHighlight":false},{"enName":"Ayatan Orta Sculpture","zhName":"阿耶檀识 Orta 塑像","count":1,"rarity":"rare","chance":5.56,"isHighlight":false},{"enName":"Brysko Neuroptics Blueprint","zhName":"Brysko 头部神经光元 蓝图","count":1,"rarity":"uncommon","chance":13.89,"isHighlight":true},{"enName":"Chips","zhName":"筹码","count":85000,"rarity":"rare","chance":5.56,"isHighlight":false}],
  "/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/CasinoTierDBountyRewards": [{"enName":"Endo","zhName":"内融核心","count":3000,"rarity":"uncommon","chance":22.22,"isHighlight":false},{"enName":"Lastbloom Signet","zhName":"终绽图章","count":30,"rarity":"uncommon","chance":22.22,"isHighlight":false},{"enName":"Fornax Alliance Ace Card","zhName":"熔城联盟 A 牌","count":4,"rarity":"uncommon","chance":16.67,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":80000,"rarity":"uncommon","chance":13.89,"isHighlight":false},{"enName":"Aya","zhName":"阿耶精华","count":1,"rarity":"rare","chance":5.56,"isHighlight":true},{"enName":"Brysko Neuroptics Blueprint","zhName":"Brysko 头部神经光元 蓝图","count":1,"rarity":"uncommon","chance":13.89,"isHighlight":true},{"enName":"Chips","zhName":"筹码","count":100000,"rarity":"rare","chance":5.56,"isHighlight":false}],
  "/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/DockTierABountyRewards": [{"enName":"Endo","zhName":"内融核心","count":1500,"rarity":"uncommon","chance":21.05,"isHighlight":false},{"enName":"Universal Amniotika","zhName":"通用羊水","count":10,"rarity":"uncommon","chance":21.05,"isHighlight":false},{"enName":"Fornax Alliance Jack Card","zhName":"熔城联盟 J 牌","count":4,"rarity":"uncommon","chance":15.79,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":50000,"rarity":"uncommon","chance":13.16,"isHighlight":false},{"enName":"Ayatan Ayr Sculpture","zhName":"阿耶檀识 Ayr 塑像","count":1,"rarity":"rare","chance":5.26,"isHighlight":false},{"enName":"Brysko Systems Blueprint","zhName":"Brysko 系统 蓝图","count":1,"rarity":"uncommon","chance":13.16,"isHighlight":true},{"enName":"Chimeric Distillate","zhName":"嵌合蒸馏液","count":5,"rarity":"rare","chance":5.26,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":65000,"rarity":"rare","chance":5.26,"isHighlight":false}],
  "/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/DockTierBBountyRewards": [{"enName":"Endo","zhName":"内融核心","count":1800,"rarity":"uncommon","chance":21.05,"isHighlight":false},{"enName":"Universal Amniotika","zhName":"通用羊水","count":15,"rarity":"uncommon","chance":21.05,"isHighlight":false},{"enName":"Fornax Alliance Queen Card","zhName":"熔城联盟 Q 牌","count":4,"rarity":"uncommon","chance":15.79,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":60000,"rarity":"uncommon","chance":13.16,"isHighlight":false},{"enName":"Ayatan Piv Sculpture","zhName":"阿耶檀识 Piv 塑像","count":1,"rarity":"rare","chance":5.26,"isHighlight":false},{"enName":"Brysko Systems Blueprint","zhName":"Brysko 系统 蓝图","count":1,"rarity":"uncommon","chance":13.16,"isHighlight":true},{"enName":"Chimeric Distillate","zhName":"嵌合蒸馏液","count":10,"rarity":"rare","chance":5.26,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":75000,"rarity":"rare","chance":5.26,"isHighlight":false}],
  "/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/DockTierCBountyRewards": [{"enName":"Endo","zhName":"内融核心","count":2400,"rarity":"uncommon","chance":22.22,"isHighlight":false},{"enName":"Universal Amniotika","zhName":"通用羊水","count":20,"rarity":"uncommon","chance":22.22,"isHighlight":false},{"enName":"Fornax Alliance King Card","zhName":"熔城联盟 K 牌","count":4,"rarity":"uncommon","chance":16.67,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":70000,"rarity":"uncommon","chance":13.89,"isHighlight":false},{"enName":"Ayatan Orta Sculpture","zhName":"阿耶檀识 Orta 塑像","count":1,"rarity":"rare","chance":5.56,"isHighlight":false},{"enName":"Brysko Systems Blueprint","zhName":"Brysko 系统 蓝图","count":1,"rarity":"uncommon","chance":13.89,"isHighlight":true},{"enName":"Chips","zhName":"筹码","count":85000,"rarity":"rare","chance":5.56,"isHighlight":false}],
  "/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/DockTierDBountyRewards": [{"enName":"Endo","zhName":"内融核心","count":3000,"rarity":"uncommon","chance":22.22,"isHighlight":false},{"enName":"Universal Amniotika","zhName":"通用羊水","count":30,"rarity":"uncommon","chance":22.22,"isHighlight":false},{"enName":"Fornax Alliance Ace Card","zhName":"熔城联盟 A 牌","count":4,"rarity":"uncommon","chance":16.67,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":80000,"rarity":"uncommon","chance":13.89,"isHighlight":false},{"enName":"Aya","zhName":"阿耶精华","count":1,"rarity":"rare","chance":5.56,"isHighlight":true},{"enName":"Brysko Systems Blueprint","zhName":"Brysko 系统 蓝图","count":1,"rarity":"uncommon","chance":13.89,"isHighlight":true},{"enName":"Chips","zhName":"筹码","count":100000,"rarity":"rare","chance":5.56,"isHighlight":false}],
  "/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/JunkyardTierABountyRewards": [{"enName":"Endo","zhName":"内融核心","count":1500,"rarity":"uncommon","chance":21.05,"isHighlight":false},{"enName":"Hydraulystic Fluid","zhName":"液压流体","count":10,"rarity":"uncommon","chance":21.05,"isHighlight":false},{"enName":"Fornax Alliance Jack Card","zhName":"熔城联盟 J 牌","count":4,"rarity":"uncommon","chance":15.79,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":50000,"rarity":"uncommon","chance":13.16,"isHighlight":false},{"enName":"Ayatan Ayr Sculpture","zhName":"阿耶檀识 Ayr 塑像","count":1,"rarity":"rare","chance":5.26,"isHighlight":false},{"enName":"Brysko Chassis Blueprint","zhName":"Brysko 机体 蓝图","count":1,"rarity":"uncommon","chance":13.16,"isHighlight":true},{"enName":"Chimeric Distillate","zhName":"嵌合蒸馏液","count":5,"rarity":"rare","chance":5.26,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":65000,"rarity":"rare","chance":5.26,"isHighlight":false}],
  "/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/JunkyardTierBBountyRewards": [{"enName":"Endo","zhName":"内融核心","count":1800,"rarity":"uncommon","chance":21.05,"isHighlight":false},{"enName":"Hydraulystic Fluid","zhName":"液压流体","count":15,"rarity":"uncommon","chance":21.05,"isHighlight":false},{"enName":"Fornax Alliance Queen Card","zhName":"熔城联盟 Q 牌","count":4,"rarity":"uncommon","chance":15.79,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":60000,"rarity":"uncommon","chance":13.16,"isHighlight":false},{"enName":"Ayatan Piv Sculpture","zhName":"阿耶檀识 Piv 塑像","count":1,"rarity":"rare","chance":5.26,"isHighlight":false},{"enName":"Brysko Chassis Blueprint","zhName":"Brysko 机体 蓝图","count":1,"rarity":"uncommon","chance":13.16,"isHighlight":true},{"enName":"Chimeric Distillate","zhName":"嵌合蒸馏液","count":10,"rarity":"rare","chance":5.26,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":75000,"rarity":"rare","chance":5.26,"isHighlight":false}],
  "/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/JunkyardTierCBountyRewards": [{"enName":"Endo","zhName":"内融核心","count":2400,"rarity":"uncommon","chance":22.22,"isHighlight":false},{"enName":"Hydraulystic Fluid","zhName":"液压流体","count":20,"rarity":"uncommon","chance":22.22,"isHighlight":false},{"enName":"Fornax Alliance King Card","zhName":"熔城联盟 K 牌","count":4,"rarity":"uncommon","chance":16.67,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":70000,"rarity":"uncommon","chance":13.89,"isHighlight":false},{"enName":"Ayatan Orta Sculpture","zhName":"阿耶檀识 Orta 塑像","count":1,"rarity":"rare","chance":5.56,"isHighlight":false},{"enName":"Brysko Chassis Blueprint","zhName":"Brysko 机体 蓝图","count":1,"rarity":"uncommon","chance":13.89,"isHighlight":true},{"enName":"Chips","zhName":"筹码","count":85000,"rarity":"rare","chance":5.56,"isHighlight":false}],
  "/Lotus/Types/Game/MissionDecks/TauFornaxMissionRewards/JunkyardTierDBountyRewards": [{"enName":"Endo","zhName":"内融核心","count":3000,"rarity":"uncommon","chance":22.22,"isHighlight":false},{"enName":"Hydraulystic Fluid","zhName":"液压流体","count":30,"rarity":"uncommon","chance":22.22,"isHighlight":false},{"enName":"Fornax Alliance Ace Card","zhName":"熔城联盟 A 牌","count":4,"rarity":"uncommon","chance":16.67,"isHighlight":false},{"enName":"Chips","zhName":"筹码","count":80000,"rarity":"uncommon","chance":13.89,"isHighlight":false},{"enName":"Aya","zhName":"阿耶精华","count":1,"rarity":"rare","chance":5.56,"isHighlight":true},{"enName":"Brysko Chassis Blueprint","zhName":"Brysko 机体 蓝图","count":1,"rarity":"uncommon","chance":13.89,"isHighlight":true},{"enName":"Chips","zhName":"筹码","count":100000,"rarity":"rare","chance":5.56,"isHighlight":false}],
}

/** 全部 52 条 /Lotus/Language/TauMafiaBounties/Challenge_* 官方简中词条（按键精确提取） */
export const FORNAX_CHALLENGE_LANG_ZH: Readonly<Record<string, string>> = {
  "/Lotus/Language/TauMafiaBounties/Challenge_TauAssassinationFastCompleteChallenge_DelayDesc": "找到双胞胎",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauAssassinationFastCompleteChallenge_Desc": "在 |COUNT| 分钟内击败双胞胎",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauAssassinationFastCompleteChallenge_Flavor": "|NPC| 刚刚锁定了杰德琳和佐芙的位置，你需要在他们转移到新藏身处之前将他们干掉。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauAssassinationFastCompleteChallenge_Name": "迅速消灭",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeBelowHalfChallenge_Desc": "净化 |COUNT| 个威胁等级低于严重级别的无垢装置",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeBelowHalfChallenge_Flavor": "整个熔城的无垢装置都已被夜灵能量淹没。|NPC| 需要你清除这些能量，并保持清除状态。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeBelowHalfChallenge_Name": "呼叫清洁工",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeCompleteWavesChallenge_Desc": "完成 |COUNT| 波次",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeCompleteWavesChallenge_Flavor": "这虽然是个艰巨的任务，但 |NPC| 指望你能比平时更久地遏制夜灵覆涌的蔓延。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeCompleteWavesChallenge_Name": "连轴转",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeProtectPillarsChallenge_Desc": "损失不超过 |COUNT| 个无垢装置",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeProtectPillarsChallenge_Flavor": "熔城远古之战时期的无垢装置根本无法抵挡日益增多的夜灵覆涌。|NPC| 要求保持舰队作战状态。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeProtectPillarsChallenge_Name": "老化的基建",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauCasinoUseSlotMachineChallenge_Desc": "旋转 |COUNT| 三眼小丑",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauCasinoUseSlotMachineChallenge_Flavor": "魂主认为庄家总是赢家，|NPC| 希望你能通过尽可能多地玩他的三眼小丑老虎机来证明他错了。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauCasinoUseSlotMachineChallenge_Name": "商务与消遣",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauConsumeBlackRainBuffsChallenge_Desc": "吸收 |COUNT| 颗夜灵雨种",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauConsumeBlackRainBuffsChallenge_Flavor": "来自死去的巢溺者和秃鹫的夜灵雨种，能为吸收它们的人赋予保护微粒。向|NPC|证明，你知道黑雨之中也蕴藏着希望。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauConsumeBlackRainBuffsChallenge_Name": "雨中舞者",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauDestroyDecorationChallenge_Desc": "摧毁 |COUNT| 个装饰",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauDestroyDecorationChallenge_Flavor": "最近，魂主和他的那些手下在他们的地盘上越来越肆无忌惮了。|NPC|希望你摧毁一些他们的贵重物品，提醒他们时刻提防你。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauDestroyDecorationChallenge_Name": "恐吓手段",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauFastCompleteChallenge_Desc": "在 |COUNT| 分钟内完成任务",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauFastCompleteChallenge_Flavor": "|NPC| 有项任务需要完成，而且要快。别耽搁了。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauFastCompleteChallenge_Name": "加急订单",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauInterceptVomalystChallenge_Desc": "击杀 |COUNT| 名轰击使",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauInterceptVomalystChallenge_Flavor": "由于溺亡帮轰击使的泛滥，熔城联盟几乎无法在不被发现的情况下开展行动。|NPC|需要你消灭这些轰击使。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauInterceptVomalystChallenge_Name": "不准告密",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauKillBlackRainEnemiesChallenge_Desc": "击杀 |COUNT| 个巢溺敌人或秃鹫",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauKillBlackRainEnemiesChallenge_Flavor": "一支溺亡帮小队被黑雨困住，如今他们已沦为巢溺的祸害。|NPC|需要你结束他们的痛苦。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauKillBlackRainEnemiesChallenge_Name": "淹死溺亡帮",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauKillEximusChallenge_Desc": "击杀 |COUNT| 名卓越者",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauKillEximusChallenge_Flavor": "魂主最近一次对熔城联盟的袭击导致许多同胞丧生。|NPC| 希望你为他们阵亡的每一位同胞击杀一只溺亡帮卓越者。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauKillEximusChallenge_Name": "一命还一命",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauKillWithSlotMachineWeaponChallenge_Desc": "使用头奖武器击杀 |COUNT| 名溺亡帮",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauKillWithSlotMachineWeaponChallenge_Flavor": "|NPC|想利用魂主的赌博生意来对付他自己。用从三眼小丑老虎机上获得的头奖武器消灭溺亡帮。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauKillWithSlotMachineWeaponChallenge_Name": "赢个不停",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauMayhemHighValueDestructiblesChallenge_Desc": "销毁 |COUNT| 个高价值物品",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauMayhemHighValueDestructiblesChallenge_Flavor": "|NPC|希望你通过袭击魂主最有价值的财产来传递一个信息。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauMayhemHighValueDestructiblesChallenge_Name": "保险噩梦",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauRacketKillThievesChallenge_Desc": "击杀 |COUNT| 名溺亡帮盗贼",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauRacketKillThievesChallenge_Flavor": "有些溺亡帮对你收回他们不义之财并不领情。|NPC|希望你杀鸡儆猴。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauRacketKillThievesChallenge_Name": "来得快，去得快",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauRacketLoseChipsOnDamageChallenge_Desc": "受到伤害时掉落筹码",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauRacketLoseChipsOnDamageChallenge_Flavor": "由于最近盗窃事件频发，溺亡帮在偷来的筹码上涂抹工业润滑剂，让攻击者难以抓牢它们。|NPC|希望你向溺亡帮证明这种策略的徒劳。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauRacketLoseChipsOnDamageChallenge_Name": "滑滑的筹码",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauSpyAvoidHackingWrongVaultChallenge_Desc": "密码错误导致宝库故障，仅允许一次宝库故障",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauSpyAvoidHackingWrongVaultChallenge_Flavor": "魂主处于高度戒备状态，他的宝库设置严密，容不得丝毫差错。密码输入错误会导致宝库立即失效，而且只允许一次宝库失效。|NPC|需要你的专业知识才能突破这一加强的防护。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauSpyAvoidHackingWrongVaultChallenge_Name": "零失误",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauSurvivalAboveHalfChallenge_Desc": "维持维生装置 |COUNT| 分钟",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauSurvivalAboveHalfChallenge_Flavor": "魂主正在用远古之战时期的化学品熏蒸熔城。|NPC|需要你维持维生装置的运转。",
  "/Lotus/Language/TauMafiaBounties/Challenge_TauSurvivalAboveHalfChallenge_Name": "凌空时刻",
}

/** 熔城赏金挑战路径（/Lotus/Types/Challenges/Tau/*）精确官中兜底映射 */
export const FORNAX_CHALLENGE_FALLBACK_ZH: Readonly<Record<string, FornaxChallengeFallback>> = {
  "/Lotus/Types/Challenges/Tau/TauAssassinationFastCompleteChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauAssassinationFastCompleteChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauAssassinationFastCompleteChallenge_Desc","name":"迅速消灭","description":"在 7 分钟内击败双胞胎","requiredCount":7},
  "/Lotus/Types/Challenges/Tau/TauAssassinationFastCompleteEasyChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauAssassinationFastCompleteChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauAssassinationFastCompleteChallenge_Desc","name":"迅速消灭","description":"在 7.5 分钟内击败双胞胎","requiredCount":7.5},
  "/Lotus/Types/Challenges/Tau/TauAssassinationFastCompleteHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauAssassinationFastCompleteChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauAssassinationFastCompleteChallenge_Desc","name":"迅速消灭","description":"在 7 分钟内击败双胞胎","requiredCount":7},
  "/Lotus/Types/Challenges/Tau/TauAssassinationFastCompleteVeryHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauAssassinationFastCompleteChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauAssassinationFastCompleteChallenge_Desc","name":"迅速消灭","description":"在 5.5 分钟内击败双胞胎","requiredCount":5.5},
  "/Lotus/Types/Challenges/Tau/TauCascadeBelowHalfChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeBelowHalfChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeBelowHalfChallenge_Desc","name":"呼叫清洁工","description":"净化 5 个威胁等级低于严重级别的无垢装置","requiredCount":5},
  "/Lotus/Types/Challenges/Tau/TauCascadeBelowHalfEasyChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeBelowHalfChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeBelowHalfChallenge_Desc","name":"呼叫清洁工","description":"净化 2 个威胁等级低于严重级别的无垢装置","requiredCount":2},
  "/Lotus/Types/Challenges/Tau/TauCascadeBelowHalfHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeBelowHalfChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeBelowHalfChallenge_Desc","name":"呼叫清洁工","description":"净化 6 个威胁等级低于严重级别的无垢装置","requiredCount":6},
  "/Lotus/Types/Challenges/Tau/TauCascadeBelowHalfVeryHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeBelowHalfChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeBelowHalfChallenge_Desc","name":"呼叫清洁工","description":"净化 8 个威胁等级低于严重级别的无垢装置","requiredCount":8},
  "/Lotus/Types/Challenges/Tau/TauCascadeCompleteWavesChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeCompleteWavesChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeCompleteWavesChallenge_Desc","name":"连轴转","description":"完成 5 波次","requiredCount":5},
  "/Lotus/Types/Challenges/Tau/TauCascadeCompleteWavesEasyChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeCompleteWavesChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeCompleteWavesChallenge_Desc","name":"连轴转","description":"完成 3 波次","requiredCount":3},
  "/Lotus/Types/Challenges/Tau/TauCascadeProtectPillarsChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeProtectPillarsChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeProtectPillarsChallenge_Desc","name":"老化的基建","description":"损失不超过 4 个无垢装置","requiredCount":4},
  "/Lotus/Types/Challenges/Tau/TauCascadeProtectPillarsEasyChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeProtectPillarsChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeProtectPillarsChallenge_Desc","name":"老化的基建","description":"损失不超过 5 个无垢装置","requiredCount":5},
  "/Lotus/Types/Challenges/Tau/TauCascadeProtectPillarsHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeProtectPillarsChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeProtectPillarsChallenge_Desc","name":"老化的基建","description":"损失不超过 4 个无垢装置","requiredCount":4},
  "/Lotus/Types/Challenges/Tau/TauCascadeProtectPillarsVeryHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeProtectPillarsChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCascadeProtectPillarsChallenge_Desc","name":"老化的基建","description":"损失不超过 2 个无垢装置","requiredCount":2},
  "/Lotus/Types/Challenges/Tau/TauCasinoUseSlotMachineChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCasinoUseSlotMachineChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCasinoUseSlotMachineChallenge_Desc","name":"商务与消遣","description":"旋转 1 三眼小丑","requiredCount":1},
  "/Lotus/Types/Challenges/Tau/TauCasinoUseSlotMachineEasyChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCasinoUseSlotMachineChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCasinoUseSlotMachineChallenge_Desc","name":"商务与消遣","description":"旋转 1 三眼小丑","requiredCount":1},
  "/Lotus/Types/Challenges/Tau/TauCasinoUseSlotMachineHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCasinoUseSlotMachineChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCasinoUseSlotMachineChallenge_Desc","name":"商务与消遣","description":"旋转 2 三眼小丑","requiredCount":2},
  "/Lotus/Types/Challenges/Tau/TauCasinoUseSlotMachineVeryHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCasinoUseSlotMachineChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauCasinoUseSlotMachineChallenge_Desc","name":"商务与消遣","description":"旋转 3 三眼小丑","requiredCount":3},
  "/Lotus/Types/Challenges/Tau/TauDestroyDecorationChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauDestroyDecorationChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauDestroyDecorationChallenge_Desc","name":"恐吓手段","description":"摧毁 20 个装饰","requiredCount":20},
  "/Lotus/Types/Challenges/Tau/TauDestroyDecorationEasyChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauDestroyDecorationChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauDestroyDecorationChallenge_Desc","name":"恐吓手段","description":"摧毁 10 个装饰","requiredCount":10},
  "/Lotus/Types/Challenges/Tau/TauDestroyDecorationHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauDestroyDecorationChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauDestroyDecorationChallenge_Desc","name":"恐吓手段","description":"摧毁 20 个装饰","requiredCount":20},
  "/Lotus/Types/Challenges/Tau/TauDestroyDecorationVeryHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauDestroyDecorationChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauDestroyDecorationChallenge_Desc","name":"恐吓手段","description":"摧毁 40 个装饰","requiredCount":40},
  "/Lotus/Types/Challenges/Tau/TauFastCompleteChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauFastCompleteChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauFastCompleteChallenge_Desc","name":"加急订单","description":"在 7 分钟内完成任务","requiredCount":7},
  "/Lotus/Types/Challenges/Tau/TauFastCompleteEasyChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauFastCompleteChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauFastCompleteChallenge_Desc","name":"加急订单","description":"在 7.5 分钟内完成任务","requiredCount":7.5},
  "/Lotus/Types/Challenges/Tau/TauFastCompleteHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauFastCompleteChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauFastCompleteChallenge_Desc","name":"加急订单","description":"在 6 分钟内完成任务","requiredCount":6},
  "/Lotus/Types/Challenges/Tau/TauFastCompleteVeryHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauFastCompleteChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauFastCompleteChallenge_Desc","name":"加急订单","description":"在 5.5 分钟内完成任务","requiredCount":5.5},
  "/Lotus/Types/Challenges/Tau/TauKillBlackRainEnemiesChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillBlackRainEnemiesChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillBlackRainEnemiesChallenge_Desc","name":"淹死溺亡帮","description":"击杀 20 个巢溺敌人或秃鹫","requiredCount":20},
  "/Lotus/Types/Challenges/Tau/TauKillBlackRainEnemiesEasyChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillBlackRainEnemiesChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillBlackRainEnemiesChallenge_Desc","name":"淹死溺亡帮","description":"击杀 10 个巢溺敌人或秃鹫","requiredCount":10},
  "/Lotus/Types/Challenges/Tau/TauKillBlackRainEnemiesHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillBlackRainEnemiesChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillBlackRainEnemiesChallenge_Desc","name":"淹死溺亡帮","description":"击杀 30 个巢溺敌人或秃鹫","requiredCount":30},
  "/Lotus/Types/Challenges/Tau/TauKillBlackRainEnemiesVeryHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillBlackRainEnemiesChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillBlackRainEnemiesChallenge_Desc","name":"淹死溺亡帮","description":"击杀 40 个巢溺敌人或秃鹫","requiredCount":40},
  "/Lotus/Types/Challenges/Tau/TauKillEximusChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillEximusChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillEximusChallenge_Desc","name":"一命还一命","description":"击杀 10 名卓越者","requiredCount":10},
  "/Lotus/Types/Challenges/Tau/TauKillEximusEasyChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillEximusChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillEximusChallenge_Desc","name":"一命还一命","description":"击杀 5 名卓越者","requiredCount":5},
  "/Lotus/Types/Challenges/Tau/TauKillEximusHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillEximusChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillEximusChallenge_Desc","name":"一命还一命","description":"击杀 15 名卓越者","requiredCount":15},
  "/Lotus/Types/Challenges/Tau/TauKillEximusVeryHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillEximusChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillEximusChallenge_Desc","name":"一命还一命","description":"击杀 20 名卓越者","requiredCount":20},
  "/Lotus/Types/Challenges/Tau/TauKillWithSlotMachineWeaponChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillWithSlotMachineWeaponChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillWithSlotMachineWeaponChallenge_Desc","name":"赢个不停","description":"使用头奖武器击杀 6 名溺亡帮","requiredCount":6},
  "/Lotus/Types/Challenges/Tau/TauKillWithSlotMachineWeaponEasyChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillWithSlotMachineWeaponChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillWithSlotMachineWeaponChallenge_Desc","name":"赢个不停","description":"使用头奖武器击杀 3 名溺亡帮","requiredCount":3},
  "/Lotus/Types/Challenges/Tau/TauKillWithSlotMachineWeaponHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillWithSlotMachineWeaponChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillWithSlotMachineWeaponChallenge_Desc","name":"赢个不停","description":"使用头奖武器击杀 9 名溺亡帮","requiredCount":9},
  "/Lotus/Types/Challenges/Tau/TauKillWithSlotMachineWeaponVeryHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillWithSlotMachineWeaponChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauKillWithSlotMachineWeaponChallenge_Desc","name":"赢个不停","description":"使用头奖武器击杀 12 名溺亡帮","requiredCount":12},
  "/Lotus/Types/Challenges/Tau/TauMayhemHighValueDestructiblesChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauMayhemHighValueDestructiblesChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauMayhemHighValueDestructiblesChallenge_Desc","name":"保险噩梦","description":"销毁 20 个高价值物品","requiredCount":20},
  "/Lotus/Types/Challenges/Tau/TauMayhemHighValueDestructiblesEasyChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauMayhemHighValueDestructiblesChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauMayhemHighValueDestructiblesChallenge_Desc","name":"保险噩梦","description":"销毁 15 个高价值物品","requiredCount":15},
  "/Lotus/Types/Challenges/Tau/TauMayhemHighValueDestructiblesHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauMayhemHighValueDestructiblesChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauMayhemHighValueDestructiblesChallenge_Desc","name":"保险噩梦","description":"销毁 20 个高价值物品","requiredCount":20},
  "/Lotus/Types/Challenges/Tau/TauMayhemHighValueDestructiblesVeryHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauMayhemHighValueDestructiblesChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauMayhemHighValueDestructiblesChallenge_Desc","name":"保险噩梦","description":"销毁 25 个高价值物品","requiredCount":25},
  "/Lotus/Types/Challenges/Tau/TauRacketKillThievesChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauRacketKillThievesChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauRacketKillThievesChallenge_Desc","name":"来得快，去得快","description":"击杀 1 名溺亡帮盗贼","requiredCount":1},
  "/Lotus/Types/Challenges/Tau/TauRacketKillThievesEasyChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauRacketKillThievesChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauRacketKillThievesChallenge_Desc","name":"来得快，去得快","description":"击杀 6 名溺亡帮盗贼","requiredCount":6},
  "/Lotus/Types/Challenges/Tau/TauRacketKillThievesHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauRacketKillThievesChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauRacketKillThievesChallenge_Desc","name":"来得快，去得快","description":"击杀 12 名溺亡帮盗贼","requiredCount":12},
  "/Lotus/Types/Challenges/Tau/TauRacketKillThievesVeryHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauRacketKillThievesChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauRacketKillThievesChallenge_Desc","name":"来得快，去得快","description":"击杀 5 名溺亡帮盗贼","requiredCount":5},
  "/Lotus/Types/Challenges/Tau/TauRacketLoseChipsOnDamageChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauRacketLoseChipsOnDamageChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauRacketLoseChipsOnDamageChallenge_Desc","name":"滑滑的筹码","description":"受到伤害时掉落筹码"},
  "/Lotus/Types/Challenges/Tau/TauSpyAvoidHackingWrongVaultChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauSpyAvoidHackingWrongVaultChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauSpyAvoidHackingWrongVaultChallenge_Desc","name":"零失误","description":"密码错误导致宝库故障，仅允许一次宝库故障"},
  "/Lotus/Types/Challenges/Tau/TauSurvivalAboveHalfChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauSurvivalAboveHalfChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauSurvivalAboveHalfChallenge_Desc","name":"凌空时刻","description":"维持维生装置 5 分钟","requiredCount":5},
  "/Lotus/Types/Challenges/Tau/TauSurvivalAboveHalfEasyChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauSurvivalAboveHalfChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauSurvivalAboveHalfChallenge_Desc","name":"凌空时刻","description":"维持维生装置 2 分钟","requiredCount":2},
  "/Lotus/Types/Challenges/Tau/TauSurvivalAboveHalfHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauSurvivalAboveHalfChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauSurvivalAboveHalfChallenge_Desc","name":"凌空时刻","description":"维持维生装置 4 分钟","requiredCount":4},
  "/Lotus/Types/Challenges/Tau/TauSurvivalAboveHalfVeryHardChallenge": {"nameKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauSurvivalAboveHalfChallenge_Name","descKey":"/Lotus/Language/TauMafiaBounties/Challenge_TauSurvivalAboveHalfChallenge_Desc","name":"凌空时刻","description":"维持维生装置 5 分钟","requiredCount":5},
}
