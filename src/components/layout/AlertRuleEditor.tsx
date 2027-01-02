import {
  useEffect,
  useId,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react'
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Compass,
  Flame,
  Globe2,
  Layers,
  Loader2,
  Mountain,
  Music,
  Play,
  Plus,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Swords,
  Target,
  X,
} from 'lucide-react'
import {
  VOID_STORM_DISABLED_TIERS,
  isPlanetAllowedForFissure,
} from '../../constants/fissureFilterRules'
import {
  resolveInheritedMissionList,
  sortMissionTypeLabels,
  sortMissionTypeOptions,
} from '../../constants/missionTypeOrder'
import {
  ALL_CORE_VENDOR_WEAPONS,
  CODA_VENDOR_WEAPONS,
  TENET_VENDOR_WEAPONS,
  VALENCE_ELEMENTS,
  resolveVendorWeaponZhName,
  type ValenceElementId,
} from '../../data/vendorWeapons'
import { VOID_TIER_LIST, type VoidTierCode } from '../../i18n/zh-CN'
import {
  AREA_BOUNTY_AREA_LABELS,
  AREA_BOUNTY_TIER_LABELS,
  DUVIRI_ISLAND_OPTIONS,
  DUVIRI_MOOD_OPTIONS,
  FORNAX_BOUNTY_HUB_LABELS,
  FORNAX_BOUNTY_TIER_LABELS,
  HEX_ALLY_NAMES,
  OPEN_WORLD_TARGET_GROUPS,
  PLAIN_BOUNTY_PLAIN_LABELS,
  PLAIN_BOUNTY_TIER_LABELS,
  SORTIE_EXCLUDABLE_MISSIONS,
  VENDOR_WEAPON_VALENCE_OPTIONS,
  WEEKLY_DAY_OF_WEEK_OPTIONS,
  WEEKLY_TODO_TARGET_OPTIONS,
  buildRuleAutoSummary,
  duviriMoodToTargetKey,
  duviriTargetKeyToMood,
  expandDuviriTargetMoods,
  hasValidFissureRuleCriteria,
  isValidHmString,
  type AlertEditorPreset,
  type AlertRule,
  type AlertRuleCategory,
  type AlertRuleDraft,
  type AreaBountyFilterArea,
  type AreaBountyTier,
  type BountyRotationFilter,
  type DuviriIslandTarget,
  type DuviriMoodTarget,
  type FilterAny,
  type FornaxBountyFilterHub,
  type FornaxBountyTier,
  type OpenWorldTargetKey,
  type PlainBountyFilterPlain,
  type PlainBountyTier,
  type VendorWeaponFilterVendor,
  type WeeklyDayOfWeek,
  type WeeklyTodoTarget,
} from '../../services/alertEngine'
import {
  SOUND_PRESET_LIST,
  notifier,
  type SoundPresetId,
} from '../../services/notifier'
import { useAlertStore } from '../../store/useAlertStore'
import {
  getStoredExportChallenges,
  getStoredZhDict,
  subscribeExportChallengesLoaded,
  subscribeZhDictLoaded,
  type ZhDictMap,
} from '../../services/api/staticCache'
import {
  buildAreaChallengeCatalog,
  buildAreaChallengeSelectOptions,
  buildPlainRewardSelectOptions,
} from '../../services/bountyChallengeOptions'
import type { ExportChallengesMap } from '../../types/endgame'
import type { FissureCategory, OpenWorldId } from '../../services/parsers/types'
import {
  ARBITRATION_MISSION_OPTIONS,
  FISSURE_MISSION_OPTIONS,
  formatLocationFallbackLabel,
  getCanonicalPlanetLabel,
  resolveEventPlanetKey,
  resolveMissionTypeKey,
  type MissionTypeKey,
  type StarChartIndex,
  type StarChartPlanetOption,
} from '../../services/starChartIndex'
import { useEndgameDataStore } from '../../store/useEndgameDataStore'
import { useLayoutStore } from '../../store/useLayoutStore'
import {
  formatArbitrationTargetLabel,
  getActiveArbitrationTargets,
} from '../../utils/arbitrationFilter'
import { FlipSwitch } from '../ui/FlipSwitch'
import { GhostCompleteInput } from '../ui/GhostCompleteInput'
import { GlideSelect, type GlideSelectOption } from '../ui/GlideSelect'
import { JellyRadio, type JellyRadioItem } from '../ui/JellyRadio'
import {
  SearchableSelect,
  type SearchableSelectOption,
} from '../ui/SearchableSelect'
import { SelectChip } from '../ui/SelectChip'

export interface AlertRuleEditorProps {
  editingRule: AlertRule | null
  initialPreset?: AlertEditorPreset | null
  existingCustomLabels?: readonly string[]
  starChart: StarChartIndex
  isStarChartLoading: boolean
  starChartError: string | null
  onReloadStarChart: () => void
  onSave: (draft: AlertRuleDraft) => void
  onSaveBatch?: (drafts: readonly AlertRuleDraft[], sourceLabel: string) => void
  onCancel: () => void
}

const CATEGORY_CHIP_ITEMS: ReadonlyArray<{
  value: AlertRuleCategory
  label: string
  icon: ReactNode
}> = [
  {
    value: 'fissure',
    label: '虚空裂缝',
    icon: <Flame className="h-3.5 w-3.5" />,
  },
  {
    value: 'arbitration',
    label: '仲裁',
    icon: <ShieldAlert className="h-3.5 w-3.5" />,
  },
  {
    value: 'openWorld',
    label: '世界状态',
    icon: <Globe2 className="h-3.5 w-3.5" />,
  },
  {
    value: 'areaBounty',
    label: '区域赏金',
    icon: <Compass className="h-3.5 w-3.5" />,
  },
  {
    value: 'fornaxBounty',
    label: '熔城赏金',
    icon: <Layers className="h-3.5 w-3.5" />,
  },
  {
    value: 'plainBounty',
    label: '平原赏金',
    icon: <Mountain className="h-3.5 w-3.5" />,
  },
  {
    value: 'vendorWeapon',
    label: '武器轮换',
    icon: <Swords className="h-3.5 w-3.5" />,
  },
  {
    value: 'incursion',
    label: '钢铁侵袭',
    icon: <ShieldAlert className="h-3.5 w-3.5" />,
  },
  {
    value: 'sortie',
    label: '每日突击',
    icon: <Target className="h-3.5 w-3.5" />,
  },
  {
    value: 'weeklyTodo',
    label: '周常催办',
    icon: <CalendarClock className="h-3.5 w-3.5" />,
  },
]

const FORNAX_HUB_RADIO_ITEMS: readonly JellyRadioItem<FornaxBountyFilterHub>[] =
  [
    { value: 'any', label: FORNAX_BOUNTY_HUB_LABELS.any },
    { value: 'casino', label: FORNAX_BOUNTY_HUB_LABELS.casino },
    { value: 'docks', label: FORNAX_BOUNTY_HUB_LABELS.docks },
    { value: 'junkyard', label: FORNAX_BOUNTY_HUB_LABELS.junkyard },
  ]

const VENDOR_FILTER_RADIO_ITEMS: readonly JellyRadioItem<VendorWeaponFilterVendor>[] =
  [
    { value: 'any', label: '不限' },
    { value: 'tenet', label: '信条（艾尔戈）' },
    { value: 'coda', label: '终幕（埃莉诺）' },
  ]

const COMMON_INCURSION_MISSIONS: readonly string[] = [
  '捕获',
  '歼灭',
  '救援',
  '破坏',
  '移动防御',
  '刺杀',
  '间谍',
  '生存',
  '防御',
  '中断',
  '拦截',
  '挖掘',
]

const COMMON_PLAIN_MISSION_TYPES: readonly string[] = [
  '歼灭',
  '捕获',
  '救援',
  '防御',
  '刺杀',
  '挖掘',
  '破坏',
  '间谍',
  '隔离库',
  '解放据点',
  '伏击',
  '净化',
  '物资回收',
]

const RULE_SOUND_TAG_MAP: Record<SoundPresetId, string> = {
  chime: '默认',
  pulse: '科技',
  soft: '轻柔',
  custom: '本地',
}

const RULE_SOUND_OPTIONS: readonly GlideSelectOption<
  SoundPresetId | 'default'
>[] = [
  { value: 'default', label: '跟随全局默认', tag: '默认' },
  ...SOUND_PRESET_LIST.map((item) => ({
    value: item.id,
    label: item.label,
    tag: RULE_SOUND_TAG_MAP[item.id],
  })),
]

const FISSURE_MODE_RADIO_ITEMS: readonly JellyRadioItem<
  FissureCategory | FilterAny
>[] = [
  { value: 'ANY', label: '不限' },
  { value: 'normal', label: '普通' },
  { value: 'steel-path', label: '钢铁' },
  { value: 'void-storm', label: '虚空风暴' },
]

const AREA_BOUNTY_RADIO_ITEMS: readonly JellyRadioItem<AreaBountyFilterArea>[] =
  [
    { value: 'any', label: AREA_BOUNTY_AREA_LABELS.any },
    { value: 'zariman', label: AREA_BOUNTY_AREA_LABELS.zariman },
    { value: 'sanctum', label: AREA_BOUNTY_AREA_LABELS.sanctum },
    { value: 'hex', label: AREA_BOUNTY_AREA_LABELS.hex },
  ]

const PLAIN_BOUNTY_RADIO_ITEMS: readonly JellyRadioItem<PlainBountyFilterPlain>[] =
  [
    { value: 'any', label: PLAIN_BOUNTY_PLAIN_LABELS.any },
    { value: 'cetus', label: PLAIN_BOUNTY_PLAIN_LABELS.cetus },
    { value: 'solaris', label: PLAIN_BOUNTY_PLAIN_LABELS.solaris },
    { value: 'deimos', label: PLAIN_BOUNTY_PLAIN_LABELS.deimos },
  ]

const ROTATION_RADIO_ITEMS: readonly JellyRadioItem<BountyRotationFilter>[] = [
  { value: 'any', label: '不限' },
  { value: 'A', label: 'A 轮' },
  { value: 'B', label: 'B 轮' },
  { value: 'C', label: 'C 轮' },
]

const COMMON_AREA_MISSION_TYPES: readonly string[] = [
  '歼灭',
  '防御',
  '移动防御',
  '虚空洪流',
  '虚空覆涌',
  '虚空决战',
  '炼金',
  '元素转换',
  '生存',
  '刺杀',
  '镜像防御',
  '中断',
  '传承种收割',
  '地狱净化',
  '杀毒',
]

const ARBITRATION_FACTION_OPTIONS: readonly SearchableSelectOption[] = [
  { value: 'ANY', label: '不限' },
  { value: 'Grineer', label: 'Grineer' },
  { value: 'Corpus', label: 'Corpus' },
  { value: 'Infested', label: 'Infested' },
  { value: '奥罗金', label: '奥罗金（Corrupted）', keywords: 'Corrupted Orokin 奥罗金' },
  { value: '低语者', label: '低语者（Murmur）', keywords: 'Murmur 低语者' },
]

const LEAD_MINUTE_PRESETS: readonly number[] = [5, 10, 15, 20]
const DUVIRI_LEAD_MINUTE_PRESETS: readonly number[] = [0, 5, 10, 15]

const DEFAULT_WEEKLY_TARGETS: readonly WeeklyTodoTarget[] = [
  'deepArchimedea',
  'temporalArchimedea',
]

const CATEGORY_NAME_SUGGESTIONS: Record<AlertRuleCategory, readonly string[]> =
  {
    fissure: [
      '钢铁中断开核桃',
      '捕获速刷核桃',
      '全能裂缝生存',
      '安魂裂缝刷灭骸',
      '钢铁虚空核桃',
    ],
    arbitration: ['仲裁中断刷生息', '仲裁生存刷生息', '仲裁防御'],
    openWorld: [
      '夜灵平野三傻',
      '夜灵平野夜晚',
      '奥布山谷温暖',
      '魔胎之境 Fass',
      '双衍王境悲伤',
      '扎里曼 Grineer',
    ],
    areaBounty: ['扎里曼速通', '1999 杀毒', '解剖圣所歼灭'],
    fornaxBounty: ['熔城 Brysko 蓝图', '熔城阿耶精华', '终绽休息室速通'],
    plainBounty: ['魔胎隔离库', '合一众 Caliban', '夜灵平野赏金'],
    vendorWeapon: ['信条 60% 满效价', '终幕高效价武器', '未毕业商店武器'],
    incursion: ['钢铁侵袭捕获速通', '钢铁侵袭歼灭', '每日钢铁侵袭'],
    sortie: ['每日突击无间谍', '每日突击刷新'],
    weeklyTodo: ['周日防漏', '双科研催办', '无尽回廊催办'],
  }

export function AlertRuleEditor({
  editingRule,
  initialPreset = null,
  existingCustomLabels = [],
  starChart,
  isStarChartLoading,
  starChartError,
  onReloadStarChart,
  onSave,
  onSaveBatch,
  onCancel,
}: AlertRuleEditorProps) {
  const planetSelectId = useId()
  const missionSelectId = useId()
  const nodeSelectId = useId()
  const arbitrationFactionSelectId = useId()
  const targetStateSelectId = useId()
  const leadInputId = useId()
  const areaTierSelectId = useId()
  const areaMissionSelectId = useId()
  const challengeSelectId = useId()
  const excludeChallengeSelectId = useId()
  const hexAllySelectId = useId()
  const plainTierSelectId = useId()
  const rewardSelectId = useId()
  const weeklyDaySelectId = useId()
  const weeklyTimeInputId = useId()
  const fornaxTierSelectId = useId()
  const fornaxMissionSelectId = useId()
  const fornaxRewardInputId = useId()
  const fornaxChallengeInputId = useId()
  const vendorWeaponSelectId = useId()
  const vendorElementSelectId = useId()
  const incursionMissionSelectId = useId()
  const areaRewardInputId = useId()
  const plainMissionSelectId = useId()
  const ruleSoundSelectId = useId()
  const labelInputId = useId()

  const areaBounties = useEndgameDataStore((s) => s.areaBounties)
  const fornaxBounties = useEndgameDataStore((s) => s.fornaxBounties)
  const openWorldBounties = useEndgameDataStore((s) => s.openWorldBounties)

  const globalSoundPreset = useAlertStore((s) => s.soundPreset)
  const globalVolume = useAlertStore((s) => s.volume)

  const arbitrationFilterTargets = useLayoutStore(
    (s) => s.arbitrationFilterTargets,
  )
  const fissureHighlightedMissions = useLayoutStore(
    (s) => s.fissurePrefs.highlightedMissions,
  )
  const areaBountiesConfig = useLayoutStore((s) => s.areaBountiesConfig)
  const fornaxBountiesConfig = useLayoutStore((s) => s.fornaxBountiesConfig)
  const plainBountiesConfig = useLayoutStore((s) => s.plainBountiesConfig)

  const [exportChallenges, setExportChallenges] =
    useState<ExportChallengesMap | null>(() => getStoredExportChallenges())
  const [zhDict, setZhDict] = useState<ZhDictMap | null>(() =>
    getStoredZhDict(),
  )

  useEffect(() => {
    const unsubChallenges = subscribeExportChallengesLoaded(setExportChallenges)
    const unsubDict = subscribeZhDictLoaded(setZhDict)
    return () => {
      unsubChallenges()
      unsubDict()
    }
  }, [])

  const [category, setCategory] = useState<AlertRuleCategory>(
    editingRule?.category ?? initialPreset?.category ?? 'fissure',
  )
  const [enabled, setEnabled] = useState<boolean>(editingRule?.enabled ?? true)
  const [label, setLabel] = useState<string>(editingRule?.label ?? '')
  const [ruleSoundPreset, setRuleSoundPreset] = useState<
    SoundPresetId | 'default'
  >(editingRule?.soundPreset ?? 'default')

  // 裂缝与仲裁筛选字段
  const [fissureMode, setFissureMode] = useState<FissureCategory | FilterAny>(
    editingRule?.category === 'fissure' ? editingRule.fissureMode : 'steel-path',
  )
  const [tierCode, setTierCode] = useState<VoidTierCode | FilterAny>(
    editingRule?.category === 'fissure' ? editingRule.tierCode : 'ANY',
  )
  const [planetKey, setPlanetKey] = useState<string | FilterAny>(
    editingRule &&
      (editingRule.category === 'fissure' ||
        editingRule.category === 'arbitration')
      ? editingRule.planetKey
      : 'ANY',
  )
  const [nodeKey, setNodeKey] = useState<string | FilterAny>(
    editingRule &&
      (editingRule.category === 'fissure' ||
        editingRule.category === 'arbitration')
      ? editingRule.nodeKey
      : 'ANY',
  )
  const [missionType, setMissionType] = useState<MissionTypeKey | FilterAny>(
    editingRule &&
      (editingRule.category === 'fissure' ||
        editingRule.category === 'arbitration')
      ? editingRule.missionType
      : 'ANY',
  )
  const [arbitrationFaction, setArbitrationFaction] = useState<
    string | FilterAny
  >(
    editingRule?.category === 'arbitration'
      ? (editingRule.faction ?? 'ANY')
      : 'ANY',
  )

  // 世界状态专属字段
  const [worldId, setWorldId] = useState<OpenWorldId>(
    editingRule?.category === 'openWorld' ? editingRule.worldId : 'cetus',
  )
  const [targetKey, setTargetKey] = useState<OpenWorldTargetKey>(
    editingRule?.category === 'openWorld'
      ? editingRule.targetKey
      : 'cetus:夜晚',
  )
  const [leadMinutes, setLeadMinutes] = useState<number>(
    editingRule?.category === 'openWorld' ? editingRule.leadMinutes : 10,
  )
  const [duviriIslands, setDuviriIslands] = useState<DuviriIslandTarget[]>(() => {
    if (
      editingRule?.category === 'openWorld' &&
      editingRule.worldId === 'duviri'
    ) {
      return [...(editingRule.duviriIslands ?? [])]
    }
    return ['bothIslands']
  })
  const [duviriMoods, setDuviriMoods] = useState<DuviriMoodTarget[]>(() => {
    if (
      editingRule?.category === 'openWorld' &&
      editingRule.worldId === 'duviri'
    ) {
      if (
        (editingRule.duviriIslands?.length ?? 0) > 0 ||
        (editingRule.duviriMoods?.length ?? 0) > 0
      ) {
        return [...(editingRule.duviriMoods ?? [])]
      }
      const derived = duviriTargetKeyToMood(editingRule.targetKey)
      return derived ? [derived] : ['Sorrow']
    }
    return []
  })

  // 区域赏金专属字段
  const [areaFilter, setAreaFilter] = useState<AreaBountyFilterArea>(
    editingRule?.category === 'areaBounty' ? editingRule.area : 'any',
  )
  const [areaTier, setAreaTier] = useState<AreaBountyTier>(
    editingRule?.category === 'areaBounty' ? (editingRule.tier ?? 'any') : 'any',
  )
  const [areaMissionType, setAreaMissionType] = useState<string>(
    editingRule?.category === 'areaBounty' ? editingRule.missionType : 'any',
  )
  const [challengeKeyword, setChallengeKeyword] = useState<string>(
    editingRule?.category === 'areaBounty' ? editingRule.challengeKeyword : '',
  )
  const [excludedChallenges, setExcludedChallenges] = useState<string[]>(
    editingRule?.category === 'areaBounty'
      ? [...(editingRule.excludedChallenges ?? [])]
      : [],
  )
  const [hexAlly, setHexAlly] = useState<string>(
    editingRule?.category === 'areaBounty' ? editingRule.hexAlly : 'any',
  )
  const [onlyAntivirus, setOnlyAntivirus] = useState<boolean>(
    editingRule?.category === 'areaBounty' ? editingRule.onlyAntivirus : false,
  )
  const [areaRewardKeyword, setAreaRewardKeyword] = useState<string>(
    editingRule?.category === 'areaBounty'
      ? (editingRule.rewardKeyword ?? '')
      : '',
  )

  // 熔城赏金专属字段
  const [fornaxHub, setFornaxHub] = useState<FornaxBountyFilterHub>(
    editingRule?.category === 'fornaxBounty' ? editingRule.hub : 'any',
  )
  const [fornaxTier, setFornaxTier] = useState<FornaxBountyTier>(
    editingRule?.category === 'fornaxBounty' ? editingRule.tier : 'any',
  )
  const [fornaxMissionType, setFornaxMissionType] = useState<string>(
    editingRule?.category === 'fornaxBounty' ? editingRule.missionType : 'any',
  )
  const [fornaxChallengeKeyword, setFornaxChallengeKeyword] = useState<string>(
    editingRule?.category === 'fornaxBounty'
      ? editingRule.challengeKeyword
      : '',
  )
  const [fornaxExcludedChallenges, setFornaxExcludedChallenges] = useState<
    string[]
  >(
    editingRule?.category === 'fornaxBounty'
      ? [...(editingRule.excludedChallenges ?? [])]
      : [],
  )
  const [fornaxRewardKeyword, setFornaxRewardKeyword] = useState<string>(
    editingRule?.category === 'fornaxBounty' ? editingRule.rewardKeyword : '',
  )

  // 平原赏金专属字段
  const [plainFilter, setPlainFilter] = useState<PlainBountyFilterPlain>(
    editingRule?.category === 'plainBounty' ? editingRule.plain : 'any',
  )
  const [plainTier, setPlainTier] = useState<PlainBountyTier>(
    editingRule?.category === 'plainBounty'
      ? (editingRule.tier ?? 'any')
      : 'any',
  )
  const [bountyRot, setBountyRot] = useState<BountyRotationFilter>(
    editingRule?.category === 'plainBounty' ? editingRule.bountyRot : 'any',
  )
  const [vaultRot, setVaultRot] = useState<BountyRotationFilter>(
    editingRule?.category === 'plainBounty' ? editingRule.vaultRot : 'any',
  )
  const [plainMissionType, setPlainMissionType] = useState<string>(
    editingRule?.category === 'plainBounty'
      ? (editingRule.missionType ?? 'any')
      : 'any',
  )
  const [rewardKeyword, setRewardKeyword] = useState<string>(
    editingRule?.category === 'plainBounty' ? editingRule.rewardKeyword : '',
  )

  // 武器数值轮换专属字段
  const [vendorFilter, setVendorFilter] = useState<VendorWeaponFilterVendor>(
    editingRule?.category === 'vendorWeapon' ? editingRule.vendor : 'any',
  )
  const [vendorWeaponKey, setVendorWeaponKey] = useState<string>(
    editingRule?.category === 'vendorWeapon' ? editingRule.weaponKey : 'any',
  )
  const [vendorElement, setVendorElement] = useState<ValenceElementId | 'any'>(
    editingRule?.category === 'vendorWeapon' ? editingRule.element : 'any',
  )
  const [vendorMinValence, setVendorMinValence] = useState<number>(
    editingRule?.category === 'vendorWeapon' ? editingRule.minValence : 55,
  )
  const [vendorIgnoreMaxed, setVendorIgnoreMaxed] = useState<boolean>(
    editingRule?.category === 'vendorWeapon' ? editingRule.ignoreMaxed : true,
  )

  // 钢铁侵袭专属字段
  const [incursionMissionType, setIncursionMissionType] = useState<string>(
    editingRule?.category === 'incursion' ? editingRule.missionType : 'any',
  )
  const [incursionOnlyUnchecked, setIncursionOnlyUnchecked] = useState<boolean>(
    editingRule?.category === 'incursion' ? editingRule.onlyUnchecked : true,
  )

  // 每日突击专属字段
  const [sortieExcludedMissions, setSortieExcludedMissions] = useState<
    string[]
  >(
    editingRule?.category === 'sortie'
      ? [...editingRule.excludedMissions]
      : [],
  )

  // 周常催办专属字段
  const [weeklyTargets, setWeeklyTargets] = useState<WeeklyTodoTarget[]>(
    editingRule?.category === 'weeklyTodo'
      ? [...editingRule.targets]
      : initialPreset?.weeklyTargets && initialPreset.weeklyTargets.length > 0
        ? [...initialPreset.weeklyTargets]
        : [...DEFAULT_WEEKLY_TARGETS],
  )
  const [weeklyDayOfWeek, setWeeklyDayOfWeek] = useState<WeeklyDayOfWeek>(
    editingRule?.category === 'weeklyTodo' ? editingRule.dayOfWeek : 0,
  )
  const [weeklyTime, setWeeklyTime] = useState<string>(
    editingRule?.category === 'weeklyTodo' ? editingRule.time : '20:00',
  )

  useEffect(() => {
    if (!editingRule) return
    setCategory(editingRule.category)
    setEnabled(editingRule.enabled)
    setLabel(editingRule.label)
    setRuleSoundPreset(editingRule.soundPreset ?? 'default')

    if (editingRule.category === 'fissure') {
      setFissureMode(editingRule.fissureMode)
      setTierCode(editingRule.tierCode)
      setPlanetKey(editingRule.planetKey)
      setNodeKey(editingRule.nodeKey)
      setMissionType(editingRule.missionType)
    } else if (editingRule.category === 'arbitration') {
      setPlanetKey(editingRule.planetKey)
      setNodeKey(editingRule.nodeKey)
      setMissionType(editingRule.missionType)
      setArbitrationFaction(editingRule.faction ?? 'ANY')
    } else if (editingRule.category === 'openWorld') {
      setWorldId(editingRule.worldId)
      setTargetKey(editingRule.targetKey)
      setLeadMinutes(editingRule.leadMinutes)
      if (editingRule.worldId === 'duviri') {
        const islands = [...(editingRule.duviriIslands ?? [])]
        const moods = [...(editingRule.duviriMoods ?? [])]
        if (islands.length === 0 && moods.length === 0) {
          const derived = duviriTargetKeyToMood(editingRule.targetKey)
          setDuviriIslands([])
          setDuviriMoods(derived ? [derived] : ['Sorrow'])
        } else {
          setDuviriIslands(islands)
          setDuviriMoods(moods)
        }
      }
    } else if (editingRule.category === 'areaBounty') {
      setAreaFilter(editingRule.area)
      setAreaTier(editingRule.tier ?? 'any')
      setAreaMissionType(editingRule.missionType)
      setChallengeKeyword(editingRule.challengeKeyword)
      setExcludedChallenges([...(editingRule.excludedChallenges ?? [])])
      setHexAlly(editingRule.hexAlly)
      setOnlyAntivirus(editingRule.onlyAntivirus)
      setAreaRewardKeyword(editingRule.rewardKeyword ?? '')
    } else if (editingRule.category === 'fornaxBounty') {
      setFornaxHub(editingRule.hub)
      setFornaxTier(editingRule.tier ?? 'any')
      setFornaxMissionType(editingRule.missionType)
      setFornaxChallengeKeyword(editingRule.challengeKeyword)
      setFornaxExcludedChallenges([...(editingRule.excludedChallenges ?? [])])
      setFornaxRewardKeyword(editingRule.rewardKeyword)
    } else if (editingRule.category === 'plainBounty') {
      setPlainFilter(editingRule.plain)
      setPlainTier(editingRule.tier ?? 'any')
      setBountyRot(editingRule.bountyRot)
      setVaultRot(editingRule.vaultRot)
      setPlainMissionType(editingRule.missionType ?? 'any')
      setRewardKeyword(editingRule.rewardKeyword)
    } else if (editingRule.category === 'vendorWeapon') {
      setVendorFilter(editingRule.vendor)
      setVendorWeaponKey(editingRule.weaponKey)
      setVendorElement(editingRule.element)
      setVendorMinValence(editingRule.minValence)
      setVendorIgnoreMaxed(editingRule.ignoreMaxed)
    } else if (editingRule.category === 'incursion') {
      setIncursionMissionType(editingRule.missionType)
      setIncursionOnlyUnchecked(editingRule.onlyUnchecked)
    } else if (editingRule.category === 'sortie') {
      setSortieExcludedMissions([...editingRule.excludedMissions])
    } else if (editingRule.category === 'weeklyTodo') {
      setWeeklyTargets([...editingRule.targets])
      setWeeklyDayOfWeek(editingRule.dayOfWeek)
      setWeeklyTime(editingRule.time)
    }
  }, [editingRule])

  useEffect(() => {
    if (editingRule || !initialPreset) return
    setCategory(initialPreset.category)
    if (
      initialPreset.category === 'weeklyTodo' &&
      initialPreset.weeklyTargets &&
      initialPreset.weeklyTargets.length > 0
    ) {
      setWeeklyTargets([...initialPreset.weeklyTargets])
    }
  }, [editingRule, initialPreset])

  // 新建态无需重复填入模板（快捷入口统一保留在外层「快捷添加」）

  const getMissionOptionsForScope = (
    targetCategory: AlertRuleCategory,
    targetMode: FissureCategory | FilterAny,
    targetTier: VoidTierCode | FilterAny,
    targetPlanetKey: string | FilterAny,
  ) => {
    const base =
      targetCategory === 'arbitration'
        ? ARBITRATION_MISSION_OPTIONS
        : FISSURE_MISSION_OPTIONS

    if (
      starChart.totalNodes === 0 ||
      (targetCategory !== 'fissure' && targetCategory !== 'arbitration')
    ) {
      return base
    }

    let scopePlanets: readonly StarChartPlanetOption[]
    if (targetPlanetKey !== 'ANY') {
      const hit = starChart.planetByKey.get(targetPlanetKey)
      scopePlanets = hit ? [hit] : []
    } else if (targetCategory === 'arbitration') {
      scopePlanets = starChart.regularPlanets
    } else {
      scopePlanets = [
        ...starChart.regularPlanets.filter((p) =>
          isPlanetAllowedForFissure(p.planetKey, false, targetMode, targetTier),
        ),
        ...starChart.proximaPlanets.filter((p) =>
          isPlanetAllowedForFissure(p.planetKey, true, targetMode, targetTier),
        ),
      ]
    }

    const existingMissionKeys = new Set<MissionTypeKey>()
    for (const planet of scopePlanets) {
      for (const node of planet.nodes) {
        if (node.defaultMissionKey) {
          existingMissionKeys.add(node.defaultMissionKey)
        }
      }
    }

    return base.filter((opt) => existingMissionKeys.has(opt.key))
  }

  /**
   * 切换类别时，清理可能跨类别失效的星球、任务类型与节点
   */
  const handleCategorySwitch = (nextCat: AlertRuleCategory) => {
    setCategory(nextCat)
    let nextPlanetKey = planetKey
    if (nextCat === 'arbitration') {
      const selectedPlanet =
        planetKey !== 'ANY' ? starChart.planetByKey.get(planetKey) : undefined
      if (selectedPlanet?.isProxima) {
        nextPlanetKey = 'ANY'
        setPlanetKey('ANY')
        setNodeKey('ANY')
      }
    } else if (nextCat === 'fissure' && planetKey !== 'ANY') {
      const selectedPlanet = starChart.planetByKey.get(planetKey)
      const isProxima = selectedPlanet?.isProxima ?? false
      if (!isPlanetAllowedForFissure(planetKey, isProxima, fissureMode, tierCode)) {
        nextPlanetKey = 'ANY'
        setPlanetKey('ANY')
        setNodeKey('ANY')
      }
    }

    if (
      (nextCat === 'fissure' || nextCat === 'arbitration') &&
      missionType !== 'ANY'
    ) {
      const validMissions = getMissionOptionsForScope(
        nextCat,
        fissureMode,
        tierCode,
        nextPlanetKey,
      )
      if (!validMissions.some((opt) => opt.key === missionType)) {
        setMissionType('ANY')
        setNodeKey('ANY')
      }
    }
  }

  /**
   * 切换裂缝类别：
   * - 选「虚空风暴」时，若当前选中安魂/全能，自动切回「不限」；
   * - 若当前已选星球或任务类型不在新范围内，自动重置为「不限」。
   */
  const handleFissureModeChange = (nextMode: FissureCategory | FilterAny) => {
    setFissureMode(nextMode)
    let nextTier = tierCode
    if (
      nextMode === 'void-storm' &&
      nextTier !== 'ANY' &&
      VOID_STORM_DISABLED_TIERS.includes(nextTier)
    ) {
      nextTier = 'ANY'
      setTierCode('ANY')
    }
    let nextPlanetKey = planetKey
    if (nextPlanetKey !== 'ANY') {
      const selectedPlanet = starChart.planetByKey.get(nextPlanetKey)
      const isProxima = selectedPlanet?.isProxima ?? false
      if (!isPlanetAllowedForFissure(nextPlanetKey, isProxima, nextMode, nextTier)) {
        nextPlanetKey = 'ANY'
        setPlanetKey('ANY')
        setNodeKey('ANY')
      }
    }
    if (missionType !== 'ANY') {
      const validMissions = getMissionOptionsForScope(
        'fissure',
        nextMode,
        nextTier,
        nextPlanetKey,
      )
      if (!validMissions.some((opt) => opt.key === missionType)) {
        setMissionType('ANY')
        setNodeKey('ANY')
      }
    }
  }

  /**
   * 切换遗物类别：
   * - 按 `fissureFilterRules.ts` 自动收窄可选星域；
   * - 若当前已选星球或任务类型不在新范围内，自动重置为「不限」。
   */
  const handleTierChange = (nextTier: VoidTierCode | FilterAny) => {
    if (
      fissureMode === 'void-storm' &&
      nextTier !== 'ANY' &&
      VOID_STORM_DISABLED_TIERS.includes(nextTier)
    ) {
      return
    }
    setTierCode(nextTier)
    let nextPlanetKey = planetKey
    if (nextPlanetKey !== 'ANY') {
      const selectedPlanet = starChart.planetByKey.get(nextPlanetKey)
      const isProxima = selectedPlanet?.isProxima ?? false
      if (!isPlanetAllowedForFissure(nextPlanetKey, isProxima, fissureMode, nextTier)) {
        nextPlanetKey = 'ANY'
        setPlanetKey('ANY')
        setNodeKey('ANY')
      }
    }
    if (missionType !== 'ANY') {
      const validMissions = getMissionOptionsForScope(
        'fissure',
        fissureMode,
        nextTier,
        nextPlanetKey,
      )
      if (!validMissions.some((opt) => opt.key === missionType)) {
        setMissionType('ANY')
        setNodeKey('ANY')
      }
    }
  }

  /**
   * 切换任务区域时，自动将节点重置为「不限」，若当前任务类型不存在于新区域也自动重置为「不限」
   */
  const handlePlanetChange = (nextPlanetKey: string) => {
    const normalized: string | FilterAny =
      nextPlanetKey && nextPlanetKey !== 'ANY' ? nextPlanetKey : 'ANY'
    setPlanetKey(normalized)
    setNodeKey('ANY')

    if (missionType !== 'ANY') {
      const validMissions = getMissionOptionsForScope(
        category,
        fissureMode,
        tierCode,
        normalized,
      )
      if (!validMissions.some((opt) => opt.key === missionType)) {
        setMissionType('ANY')
      }
    }
  }

  /**
   * 切换任务类型时，若已选具体节点与新任务类型不一致，自动将节点重置为「不限（ANY）」
   */
  const handleMissionTypeChange = (nextMission: MissionTypeKey | FilterAny) => {
    setMissionType(nextMission)
    if (nextMission !== 'ANY' && nodeKey !== 'ANY') {
      const nodeOption = starChart.nodeByKey.get(nodeKey)
      if (
        nodeOption &&
        nodeOption.defaultMissionKey !== null &&
        nodeOption.defaultMissionKey !== nextMission
      ) {
        setNodeKey('ANY')
      }
    }
  }

  const handleOpenWorldChange = (nextWorldId: OpenWorldId) => {
    setWorldId(nextWorldId)
    if (nextWorldId === 'duviri') {
      if (duviriIslands.length === 0 && duviriMoods.length === 0) {
        setDuviriIslands(['bothIslands'])
      }
      setTargetKey('duviri:悲伤')
      return
    }
    if (leadMinutes <= 0) {
      setLeadMinutes(10)
    }
    const group = OPEN_WORLD_TARGET_GROUPS.find((g) => g.worldId === nextWorldId)
    if (group && group.options.length > 0) {
      const stillMatches = group.options.some((opt) => opt.key === targetKey)
      if (!stillMatches) {
        setTargetKey(group.options[0].key)
      }
    }
  }

  const handleToggleDuviriIsland = (island: DuviriIslandTarget) => {
    setDuviriIslands((prev) =>
      prev.includes(island)
        ? prev.filter((item) => item !== island)
        : [...prev, island],
    )
  }

  const handleToggleDuviriMood = (mood: DuviriMoodTarget) => {
    setDuviriMoods((prev) =>
      prev.includes(mood)
        ? prev.filter((item) => item !== mood)
        : [...prev, mood],
    )
  }

  // 根据类别、模式与遗物纪元计算当前可用的星球分组
  const planetGroups = useMemo(() => {
    if (category === 'arbitration') {
      return [
        {
          groupLabel: '常规星图',
          items: starChart.regularPlanets,
        },
      ].filter((g) => g.items.length > 0)
    }

    const regularGroup: {
      groupLabel: string
      items: readonly StarChartPlanetOption[]
    } = {
      groupLabel: '常规星图',
      items: starChart.regularPlanets.filter((p) =>
        isPlanetAllowedForFissure(p.planetKey, false, fissureMode, tierCode),
      ),
    }
    const proximaGroup: {
      groupLabel: string
      items: readonly StarChartPlanetOption[]
    } = {
      groupLabel: '九重天比邻星（虚空风暴）',
      items: starChart.proximaPlanets.filter((p) =>
        isPlanetAllowedForFissure(p.planetKey, true, fissureMode, tierCode),
      ),
    }

    const ordered =
      fissureMode === 'void-storm'
        ? [proximaGroup, regularGroup]
        : [regularGroup, proximaGroup]

    return ordered.filter((g) => g.items.length > 0)
  }, [
    category,
    fissureMode,
    tierCode,
    starChart.proximaPlanets,
    starChart.regularPlanets,
  ])

  const selectedPlanetOption =
    planetKey !== 'ANY' ? starChart.planetByKey.get(planetKey) : undefined

  const selectedNodeOption =
    nodeKey !== 'ANY' ? starChart.nodeByKey.get(nodeKey) : undefined

  // 任务类型选项：严格按当前已选「任务区域」（或当前裂缝类别+遗物类别下所有有效区域并集）过滤，扁平展示无分组
  const availableMissionOptions = useMemo(() => {
    const base =
      category === 'arbitration'
        ? ARBITRATION_MISSION_OPTIONS
        : FISSURE_MISSION_OPTIONS

    if (
      starChart.totalNodes === 0 ||
      (category !== 'fissure' && category !== 'arbitration')
    ) {
      return sortMissionTypeOptions(base)
    }

    const scopePlanets: readonly StarChartPlanetOption[] = selectedPlanetOption
      ? [selectedPlanetOption]
      : planetGroups.flatMap((g) => g.items)

    const existingMissionKeys = new Set<MissionTypeKey>()
    for (const planet of scopePlanets) {
      for (const node of planet.nodes) {
        if (node.defaultMissionKey) {
          existingMissionKeys.add(node.defaultMissionKey)
        }
      }
    }

    return sortMissionTypeOptions(
      base.filter((opt) => existingMissionKeys.has(opt.key)),
    )
  }, [category, planetGroups, selectedPlanetOption, starChart.totalNodes])

  // 仅在虚空裂缝模式为「不限」且同时包含常规星图与九重天比邻星两类区域时，才显示分组标题
  const shouldGroupPlanets =
    category === 'fissure' &&
    fissureMode === 'ANY' &&
    planetGroups.length > 1

  const planetSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    const list: SearchableSelectOption[] = [{ value: 'ANY', label: '不限' }]
    if (planetKey !== 'ANY' && !selectedPlanetOption) {
      list.push({
        value: planetKey,
        label: getCanonicalPlanetLabel(planetKey),
        keywords: planetKey,
      })
    }
    for (const group of planetGroups) {
      for (const planet of group.items) {
        list.push({
          value: planet.planetKey,
          label: planet.planetName,
          keywords: planet.planetKey,
          group: shouldGroupPlanets ? group.groupLabel : undefined,
        })
      }
    }
    return list
  }, [planetGroups, planetKey, selectedPlanetOption, shouldGroupPlanets])

  const missionSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    return [
      { value: 'ANY', label: '不限' },
      ...availableMissionOptions.map((opt) => ({
        value: opt.key,
        label: opt.label,
        keywords: opt.aliases.join(' '),
      })),
    ]
  }, [availableMissionOptions])

  // 节点候选列表：严格按「星球 + 任务类型」交集过滤
  const intersectingPlanetNodes = useMemo(() => {
    if (!selectedPlanetOption) return []
    if (missionType === 'ANY') return selectedPlanetOption.nodes
    return selectedPlanetOption.nodes.filter(
      (node) => node.defaultMissionKey === missionType,
    )
  }, [selectedPlanetOption, missionType])

  const isNodeSelectDisabled = planetKey === 'ANY' || !selectedPlanetOption

  const nodeDisabledHint =
    planetKey === 'ANY'
      ? '请先选择任务区域（默认不限节点）'
      : isStarChartLoading
        ? '正在加载该星球节点列表...'
        : nodeKey !== 'ANY'
          ? `已选节点：${formatLocationFallbackLabel(nodeKey)}`
          : '请先选择任务区域（默认不限节点）'

  const nodeSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    if (isNodeSelectDisabled) return []
    const list: SearchableSelectOption[] = [{ value: 'ANY', label: '不限' }]
    if (
      nodeKey !== 'ANY' &&
      !intersectingPlanetNodes.some((n) => n.nodeKey === nodeKey)
    ) {
      list.push({
        value: nodeKey,
        label: selectedNodeOption
          ? selectedNodeOption.displayLabel
          : formatLocationFallbackLabel(nodeKey),
        keywords: selectedNodeOption?.searchTokens ?? nodeKey,
      })
    }
    for (const node of intersectingPlanetNodes) {
      list.push({
        value: node.nodeKey,
        label: node.displayLabel,
        keywords: node.searchTokens,
      })
    }
    return list
  }, [
    isNodeSelectDisabled,
    nodeKey,
    intersectingPlanetNodes,
    selectedNodeOption,
  ])

  // 区域赏金挑战词库（按区域动态提取 + 数字归一化去重）
  const areaChallengeCatalog = useMemo(
    () => buildAreaChallengeCatalog(exportChallenges, zhDict, areaBounties),
    [exportChallenges, zhDict, areaBounties],
  )

  const areaChallengeSelectOptions = useMemo<SearchableSelectOption[]>(
    () =>
      buildAreaChallengeSelectOptions(
        areaFilter,
        areaChallengeCatalog,
        challengeKeyword,
      ),
    [areaFilter, areaChallengeCatalog, challengeKeyword],
  )

  const excludeChallengeSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    const excludedSet = new Set(
      excludedChallenges.map((item) => item.trim().toLowerCase()),
    )
    return areaChallengeSelectOptions.filter(
      (opt) => opt.value !== '' && !excludedSet.has(opt.value.toLowerCase()),
    )
  }, [areaChallengeSelectOptions, excludedChallenges])

  const handleChallengeKeywordChange = (nextChallenge: string) => {
    setChallengeKeyword(nextChallenge)
    const trimmedLower = nextChallenge.trim().toLowerCase()
    if (trimmedLower) {
      setExcludedChallenges((prev) =>
        prev.filter((item) => item.trim().toLowerCase() !== trimmedLower),
      )
    }
  }

  const handleAddExcludedChallenge = (nextExcluded: string) => {
    const trimmed = nextExcluded.trim()
    if (!trimmed) return
    const lower = trimmed.toLowerCase()
    setExcludedChallenges((prev) =>
      prev.some((item) => item.trim().toLowerCase() === lower)
        ? prev
        : [...prev, trimmed],
    )
    if (challengeKeyword.trim().toLowerCase() === lower) {
      setChallengeKeyword('')
    }
  }

  const handleRemoveExcludedChallenge = (target: string) => {
    const lower = target.trim().toLowerCase()
    setExcludedChallenges((prev) =>
      prev.filter((item) => item.trim().toLowerCase() !== lower),
    )
  }

  const areaTierSelectOptions = useMemo<GlideSelectOption<AreaBountyTier>[]>(
    () => {
      const base: GlideSelectOption<AreaBountyTier>[] = [
        { value: 'any', label: AREA_BOUNTY_TIER_LABELS.any, textValue: '不限' },
        {
          value: 'highest',
          label: AREA_BOUNTY_TIER_LABELS.highest,
          textValue: '最高阶',
        },
        {
          value: 'high',
          label: AREA_BOUNTY_TIER_LABELS.high,
          textValue: '最高阶和次高阶',
        },
        { value: '1', label: '1 阶', textValue: '1 阶' },
        { value: '2', label: '2 阶', textValue: '2 阶' },
        { value: '3', label: '3 阶', textValue: '3 阶' },
        { value: '4', label: '4 阶', textValue: '4 阶' },
        { value: '5', label: '5 阶', textValue: '5 阶' },
      ]
      if (areaFilter === 'hex' || areaFilter === 'any') {
        base.push({ value: '6', label: '6 阶', textValue: '6 阶' })
      }
      return base
    },
    [areaFilter],
  )

  const plainTierSelectOptions = useMemo<GlideSelectOption<PlainBountyTier>[]>(
    () => {
      const list: GlideSelectOption<PlainBountyTier>[] = [
        { value: 'any', label: PLAIN_BOUNTY_TIER_LABELS.any, textValue: '不限' },
        {
          value: 'highest',
          label: PLAIN_BOUNTY_TIER_LABELS.highest,
          textValue: '5 阶普通',
        },
        {
          value: 'steel',
          label: 'Lv100 钢铁',
          textValue: 'Lv100 钢铁',
        },
      ]
      if (plainFilter !== 'deimos') {
        list.push({
          value: 'narmer',
          label: PLAIN_BOUNTY_TIER_LABELS.narmer,
          textValue: '合一众',
        })
      }
      if (plainFilter === 'deimos' || plainFilter === 'any') {
        list.push({
          value: 'vault',
          label: PLAIN_BOUNTY_TIER_LABELS.vault,
          textValue: '隔离库',
        })
      }
      list.push(
        { value: '1', label: '1 阶', textValue: '1 阶' },
        { value: '2', label: '2 阶', textValue: '2 阶' },
        { value: '3', label: '3 阶', textValue: '3 阶' },
        { value: '4', label: '4 阶', textValue: '4 阶' },
        { value: '5', label: '5 阶', textValue: '5 阶' },
      )
      return list
    },
    [plainFilter],
  )

  const plainRewardSelectOptions = useMemo<SearchableSelectOption[]>(
    () =>
      buildPlainRewardSelectOptions(
        plainFilter,
        openWorldBounties,
        rewardKeyword,
      ),
    [plainFilter, openWorldBounties, rewardKeyword],
  )

  const handleAreaFilterChange = (nextArea: AreaBountyFilterArea) => {
    setAreaFilter(nextArea)
    if (nextArea !== 'hex') {
      setHexAlly('any')
      setOnlyAntivirus(false)
      if (nextArea !== 'any' && areaTier === '6') {
        setAreaTier('any')
      }
    }
    if (nextArea !== 'any') {
      const allowedLowerSet = new Set(
        areaChallengeCatalog.byArea[nextArea].map((c) => c.toLowerCase()),
      )
      if (
        challengeKeyword.trim() &&
        !allowedLowerSet.has(challengeKeyword.trim().toLowerCase())
      ) {
        setChallengeKeyword('')
      }
      setExcludedChallenges((prev) =>
        prev.filter((item) => allowedLowerSet.has(item.trim().toLowerCase())),
      )
    }
  }

  const handlePlainFilterChange = (nextPlain: PlainBountyFilterPlain) => {
    setPlainFilter(nextPlain)
    if (nextPlain !== 'deimos') {
      setVaultRot('any')
      if (nextPlain !== 'any' && plainTier === 'vault') {
        setPlainTier('any')
      }
    } else if (plainTier === 'narmer') {
      setPlainTier('any')
    }

    if (nextPlain !== 'any' && rewardKeyword.trim()) {
      const nextOptions = buildPlainRewardSelectOptions(
        nextPlain,
        openWorldBounties,
        '',
      )
      const currentLower = rewardKeyword.trim().toLowerCase()
      if (!nextOptions.some((o) => o.value.toLowerCase() === currentLower)) {
        setRewardKeyword('')
      }
    }
  }

  // 区域赏金任务类型候选（实盘赏金 + 常见任务类型去重汇总）
  const areaMissionSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    const set = new Set<string>()
    const hubs =
      areaFilter === 'zariman'
        ? [areaBounties.zariman]
        : areaFilter === 'sanctum'
          ? [areaBounties.sanctum]
          : areaFilter === 'hex'
            ? [areaBounties.hex1999]
            : [areaBounties.zariman, areaBounties.sanctum, areaBounties.hex1999]

    for (const hub of hubs) {
      for (const item of hub.items) {
        const m = item.missionType.trim()
        if (m) set.add(m)
      }
    }
    for (const fallbackMission of COMMON_AREA_MISSION_TYPES) {
      set.add(fallbackMission)
    }
    if (areaMissionType !== 'any' && areaMissionType.trim()) {
      set.add(areaMissionType.trim())
    }

    const sorted = sortMissionTypeLabels(set)
    return [
      { value: 'any', label: '不限' },
      ...sorted.map((m) => ({ value: m, label: m })),
    ]
  }, [areaBounties, areaFilter, areaMissionType])

  const hexAllySelectOptions = useMemo<GlideSelectOption<string>[]>(
    () => [
      { value: 'any', label: '不限', textValue: '不限' },
      ...HEX_ALLY_NAMES.map((name) => ({
        value: name,
        label: name,
        textValue: name,
      })),
    ],
    [],
  )

  const weeklyDaySelectOptions = useMemo<GlideSelectOption<string>[]>(
    () =>
      WEEKLY_DAY_OF_WEEK_OPTIONS.map((opt) => ({
        value: String(opt.value),
        label: opt.label,
        textValue: opt.label,
      })),
    [],
  )

  const handleToggleWeeklyTarget = (target: WeeklyTodoTarget) => {
    setWeeklyTargets((prev) => {
      if (prev.includes(target)) {
        if (prev.length <= 1) return prev
        return prev.filter((item) => item !== target)
      }
      return [...prev, target]
    })
  }

  const currentDraft: AlertRuleDraft = useMemo(() => {
    const soundPatch =
      ruleSoundPreset !== 'default' ? { soundPreset: ruleSoundPreset } : {}

    if (category === 'fissure') {
      return {
        category: 'fissure',
        enabled,
        label,
        fissureMode,
        tierCode,
        planetKey,
        nodeKey: planetKey === 'ANY' ? 'ANY' : nodeKey,
        missionType,
        ...soundPatch,
      }
    }
    if (category === 'arbitration') {
      return {
        category: 'arbitration',
        enabled,
        label,
        planetKey,
        nodeKey: planetKey === 'ANY' ? 'ANY' : nodeKey,
        missionType,
        ...(arbitrationFaction !== 'ANY'
          ? { faction: arbitrationFaction }
          : {}),
        ...soundPatch,
      }
    }
    if (category === 'openWorld') {
      if (worldId === 'duviri') {
        const expanded = expandDuviriTargetMoods(duviriIslands, duviriMoods)
        const canonicalTargetKey = expanded[0]
          ? duviriMoodToTargetKey(expanded[0])
          : 'duviri:悲伤'
        const safeLead = Number.isFinite(leadMinutes)
          ? Math.min(60, Math.max(0, Math.round(leadMinutes)))
          : 5
        return {
          category: 'openWorld',
          enabled,
          label,
          worldId: 'duviri',
          targetKey: canonicalTargetKey,
          leadMinutes: safeLead,
          duviriIslands,
          duviriMoods,
          ...soundPatch,
        }
      }
      return {
        category: 'openWorld',
        enabled,
        label,
        worldId,
        targetKey,
        leadMinutes: Math.min(60, Math.max(1, Math.round(leadMinutes || 10))),
        ...soundPatch,
      }
    }
    if (category === 'areaBounty') {
      const trimmedReward = areaRewardKeyword.trim()
      return {
        category: 'areaBounty',
        enabled,
        label,
        area: areaFilter,
        tier:
          areaTier === '6' && areaFilter !== 'hex' && areaFilter !== 'any'
            ? 'any'
            : areaTier,
        missionType: areaMissionType,
        challengeKeyword: challengeKeyword.trim(),
        excludedChallenges,
        hexAlly: areaFilter === 'hex' ? hexAlly : 'any',
        onlyAntivirus: areaFilter === 'hex' ? onlyAntivirus : false,
        ...(trimmedReward ? { rewardKeyword: trimmedReward } : {}),
        ...soundPatch,
      }
    }
    if (category === 'fornaxBounty') {
      return {
        category: 'fornaxBounty',
        enabled,
        label,
        hub: fornaxHub,
        tier: fornaxTier,
        missionType: fornaxMissionType,
        challengeKeyword: fornaxChallengeKeyword.trim(),
        excludedChallenges: fornaxExcludedChallenges,
        rewardKeyword: fornaxRewardKeyword.trim(),
        ...soundPatch,
      }
    }
    if (category === 'plainBounty') {
      return {
        category: 'plainBounty',
        enabled,
        label,
        plain: plainFilter,
        tier:
          (plainTier === 'narmer' && plainFilter === 'deimos') ||
          (plainTier === 'vault' &&
            (plainFilter === 'cetus' || plainFilter === 'solaris'))
            ? 'any'
            : plainTier,
        bountyRot,
        vaultRot: plainFilter === 'deimos' ? vaultRot : 'any',
        ...(plainMissionType !== 'any' ? { missionType: plainMissionType } : {}),
        rewardKeyword: rewardKeyword.trim(),
        ...soundPatch,
      }
    }
    if (category === 'vendorWeapon') {
      return {
        category: 'vendorWeapon',
        enabled,
        label,
        vendor: vendorFilter,
        weaponKey: vendorWeaponKey,
        element: vendorElement,
        minValence: vendorMinValence,
        ignoreMaxed: vendorIgnoreMaxed,
        ...soundPatch,
      }
    }
    if (category === 'incursion') {
      return {
        category: 'incursion',
        enabled,
        label,
        missionType: incursionMissionType,
        onlyUnchecked: incursionOnlyUnchecked,
        ...soundPatch,
      }
    }
    if (category === 'sortie') {
      return {
        category: 'sortie',
        enabled,
        label,
        excludedMissions: sortieExcludedMissions,
        ...soundPatch,
      }
    }
    return {
      category: 'weeklyTodo',
      enabled,
      label,
      targets:
        weeklyTargets.length > 0
          ? weeklyTargets
          : ['deepArchimedea', 'temporalArchimedea'],
      dayOfWeek: weeklyDayOfWeek,
      time: isValidHmString(weeklyTime) ? weeklyTime : '20:00',
      ...soundPatch,
    }
  }, [
    category,
    enabled,
    label,
    ruleSoundPreset,
    fissureMode,
    tierCode,
    planetKey,
    nodeKey,
    missionType,
    arbitrationFaction,
    worldId,
    targetKey,
    leadMinutes,
    duviriIslands,
    duviriMoods,
    areaFilter,
    areaTier,
    areaMissionType,
    challengeKeyword,
    excludedChallenges,
    hexAlly,
    onlyAntivirus,
    areaRewardKeyword,
    fornaxHub,
    fornaxTier,
    fornaxMissionType,
    fornaxChallengeKeyword,
    fornaxExcludedChallenges,
    fornaxRewardKeyword,
    plainFilter,
    plainTier,
    bountyRot,
    vaultRot,
    plainMissionType,
    rewardKeyword,
    vendorFilter,
    vendorWeaponKey,
    vendorElement,
    vendorMinValence,
    vendorIgnoreMaxed,
    incursionMissionType,
    incursionOnlyUnchecked,
    sortieExcludedMissions,
    weeklyTargets,
    weeklyDayOfWeek,
    weeklyTime,
  ])

  const isFissureAllAnyInvalid =
    currentDraft.category === 'fissure' &&
    !hasValidFissureRuleCriteria(currentDraft)

  const isDuviriSelectionEmpty =
    category === 'openWorld' &&
    worldId === 'duviri' &&
    duviriIslands.length === 0 &&
    duviriMoods.length === 0

  const isSubmitInvalid = isFissureAllAnyInvalid || isDuviriSelectionEmpty

  const autoSummaryPreview = useMemo(
    () => buildRuleAutoSummary(currentDraft, starChart),
    [currentDraft, starChart],
  )

  // 上下文智能候选词源：首位为当前条件自动摘要 + 分类常用简称 + 历史已保存自定义名称
  const nameSuggestions = useMemo(() => {
    const merged: string[] = [
      autoSummaryPreview,
      ...CATEGORY_NAME_SUGGESTIONS[category],
      ...existingCustomLabels,
    ]
    const unique: string[] = []
    const seen = new Set<string>()
    for (const raw of merged) {
      const trimmed = raw.trim()
      if (!trimmed) continue
      const key = trimmed.toLowerCase()
      if (seen.has(key)) continue
      seen.add(key)
      unique.push(trimmed)
    }
    return unique
  }, [autoSummaryPreview, category, existingCustomLabels])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (isSubmitInvalid) return
    onSave(currentDraft)
  }

  const watchImportSpec = useMemo<{
    sourceLabel: string
    hint: string
    items: Array<{
      key: string
      chipLabel: string
      draft: AlertRuleDraft
      applyToForm: () => void
    }>
  } | null>(() => {
    if (editingRule) return null
    const soundPatch =
      ruleSoundPreset !== 'default' ? { soundPreset: ruleSoundPreset } : {}

    if (category === 'arbitration') {
      const activeTargets = getActiveArbitrationTargets(arbitrationFilterTargets)
      if (activeTargets.length === 0) return null

      const resolvePlanetKeyForTarget = (
        planetName?: string,
        nodeCode?: string,
      ): string | FilterAny => {
        if (nodeCode) {
          const indexed = starChart.nodeByKey.get(nodeCode)
          if (indexed) return indexed.planetKey
        }
        if (planetName) {
          const viaHelper = resolveEventPlanetKey(
            nodeCode ?? '',
            planetName,
            starChart,
          )
          if (viaHelper) return viaHelper
          const matchedPlanet = starChart.planets.find(
            (p) => p.planetName === planetName,
          )
          if (matchedPlanet) return matchedPlanet.planetKey
        }
        return 'ANY'
      }

      const items = activeTargets.map((target) => {
        const resolvedPlanet = resolvePlanetKeyForTarget(
          target.planetName,
          target.nodeCode,
        )
        const resolvedNode: string | FilterAny =
          target.nodeCode && resolvedPlanet !== 'ANY'
            ? target.nodeCode
            : 'ANY'
        const resolvedMission: MissionTypeKey | FilterAny = target.missionType
          ? (resolveMissionTypeKey(target.missionType) ?? 'ANY')
          : 'ANY'
        const resolvedFaction: string | FilterAny = target.faction ?? 'ANY'

        const draft: AlertRuleDraft = {
          category: 'arbitration',
          enabled: true,
          label: '',
          planetKey: resolvedPlanet,
          nodeKey: resolvedNode,
          missionType: resolvedMission,
          ...(resolvedFaction !== 'ANY' ? { faction: resolvedFaction } : {}),
          ...soundPatch,
        }

        return {
          key: target.id,
          chipLabel: formatArbitrationTargetLabel(target),
          draft,
          applyToForm: () => {
            setPlanetKey(resolvedPlanet)
            setNodeKey(resolvedNode)
            setMissionType(resolvedMission)
            setArbitrationFaction(resolvedFaction)
          },
        }
      })

      return {
        sourceLabel: '仲裁目标关注',
        hint: '点选填入表单，或一键全部转为仲裁提醒',
        items,
      }
    }

    if (category === 'fissure') {
      if (fissureHighlightedMissions.length === 0) return null
      const items: Array<{
        key: string
        chipLabel: string
        draft: AlertRuleDraft
        applyToForm: () => void
      }> = []

      for (const missionLabel of fissureHighlightedMissions) {
        const mKey = resolveMissionTypeKey(missionLabel)
        if (!mKey) continue
        const draft: AlertRuleDraft = {
          category: 'fissure',
          enabled: true,
          label: '',
          fissureMode,
          tierCode,
          planetKey,
          nodeKey: planetKey === 'ANY' ? 'ANY' : nodeKey,
          missionType: mKey,
          ...soundPatch,
        }
        items.push({
          key: mKey,
          chipLabel: missionLabel,
          draft,
          applyToForm: () => {
            setMissionType(mKey)
          },
        })
      }

      if (items.length === 0) return null
      return {
        sourceLabel: '虚空裂缝高亮任务',
        hint: '继承当前裂缝类别/纪元，点击填入或一键全部添加',
        items,
      }
    }

    if (category === 'areaBounty') {
      const items: Array<{
        key: string
        chipLabel: string
        draft: AlertRuleDraft
        applyToForm: () => void
      }> = []
      const seen = new Set<string>()

      const pushAreaMission = (
        targetArea: AreaBountyFilterArea,
        mission: string,
      ) => {
        const sig = `m:${targetArea}:${mission}`
        if (seen.has(sig)) return
        seen.add(sig)
        const safeTier: AreaBountyTier =
          areaTier === '6' && targetArea !== 'hex' && targetArea !== 'any'
            ? 'any'
            : areaTier
        const draft: AlertRuleDraft = {
          category: 'areaBounty',
          enabled: true,
          label: '',
          area: targetArea,
          tier: safeTier,
          missionType: mission,
          challengeKeyword: challengeKeyword.trim(),
          excludedChallenges,
          hexAlly: targetArea === 'hex' ? hexAlly : 'any',
          onlyAntivirus: targetArea === 'hex' ? onlyAntivirus : false,
          ...soundPatch,
        }
        items.push({
          key: sig,
          chipLabel:
            targetArea === 'any'
              ? mission
              : `${AREA_BOUNTY_AREA_LABELS[targetArea]} · ${mission}`,
          draft,
          applyToForm: () => {
            setAreaFilter(targetArea)
            setAreaMissionType(mission)
          },
        })
      }

      const pushAreaReward = (
        targetArea: Exclude<AreaBountyFilterArea, 'any'>,
        reward: string,
      ) => {
        const trimmed = reward.trim()
        if (!trimmed) return
        const sig = `r:${targetArea}:${trimmed}`
        if (seen.has(sig)) return
        seen.add(sig)
        const safeTier: AreaBountyTier =
          areaTier === '6' && targetArea !== 'hex' ? 'any' : areaTier
        const draft: AlertRuleDraft = {
          category: 'areaBounty',
          enabled: true,
          label: '',
          area: targetArea,
          tier: safeTier,
          missionType: 'any',
          challengeKeyword: '',
          excludedChallenges,
          hexAlly: 'any',
          onlyAntivirus: false,
          rewardKeyword: trimmed,
          ...soundPatch,
        }
        items.push({
          key: sig,
          chipLabel: `${AREA_BOUNTY_AREA_LABELS[targetArea]} · 掉落:${trimmed}`,
          draft,
          applyToForm: () => {
            setAreaFilter(targetArea)
            setAreaRewardKeyword(trimmed)
          },
        })
      }

      const subKeys = ['zariman', 'sanctum', 'hex'] as const
      if (areaFilter === 'any') {
        for (const m of areaBountiesConfig.highlightedMissions) {
          pushAreaMission('any', m)
        }
        for (const sub of subKeys) {
          const override = areaBountiesConfig.subFilters[sub].highlightedMissions
          if (override && override.length > 0) {
            for (const m of override) pushAreaMission(sub, m)
          }
          for (const r of areaBountiesConfig.subFilters[sub].focusRewards) {
            pushAreaReward(sub, r)
          }
        }
      } else {
        const resolved = resolveInheritedMissionList(
          areaBountiesConfig.highlightedMissions,
          areaBountiesConfig.subFilters[areaFilter].highlightedMissions,
        )
        for (const m of resolved.effective) pushAreaMission(areaFilter, m)
        for (const r of areaBountiesConfig.subFilters[areaFilter].focusRewards) {
          pushAreaReward(areaFilter, r)
        }
      }

      if (items.length === 0) return null
      return {
        sourceLabel: '区域赏金关注目标',
        hint: '含高亮任务与关注奖励，点选填入或一键全部添加',
        items,
      }
    }

    if (category === 'fornaxBounty') {
      const items: Array<{
        key: string
        chipLabel: string
        draft: AlertRuleDraft
        applyToForm: () => void
      }> = []
      const seen = new Set<string>()
      const hubKeys = ['casino', 'docks', 'junkyard'] as const

      const pushFornaxMission = (
        targetHub: FornaxBountyFilterHub,
        mission: string,
      ) => {
        const sig = `m:${targetHub}:${mission}`
        if (seen.has(sig)) return
        seen.add(sig)
        const draft: AlertRuleDraft = {
          category: 'fornaxBounty',
          enabled: true,
          label: '',
          hub: targetHub,
          tier: fornaxTier,
          missionType: mission,
          challengeKeyword: fornaxChallengeKeyword.trim(),
          excludedChallenges: fornaxExcludedChallenges,
          rewardKeyword: '',
          ...soundPatch,
        }
        items.push({
          key: sig,
          chipLabel:
            targetHub === 'any'
              ? mission
              : `${FORNAX_BOUNTY_HUB_LABELS[targetHub]} · ${mission}`,
          draft,
          applyToForm: () => {
            setFornaxHub(targetHub)
            setFornaxMissionType(mission)
          },
        })
      }

      const pushFornaxReward = (
        targetHub: Exclude<FornaxBountyFilterHub, 'any'>,
        reward: string,
      ) => {
        const trimmed = reward.trim()
        if (!trimmed) return
        const sig = `r:${targetHub}:${trimmed}`
        if (seen.has(sig)) return
        seen.add(sig)
        const draft: AlertRuleDraft = {
          category: 'fornaxBounty',
          enabled: true,
          label: '',
          hub: targetHub,
          tier: fornaxTier,
          missionType: 'any',
          challengeKeyword: '',
          excludedChallenges: fornaxExcludedChallenges,
          rewardKeyword: trimmed,
          ...soundPatch,
        }
        items.push({
          key: sig,
          chipLabel: `${FORNAX_BOUNTY_HUB_LABELS[targetHub]} · 掉落:${trimmed}`,
          draft,
          applyToForm: () => {
            setFornaxHub(targetHub)
            setFornaxRewardKeyword(trimmed)
          },
        })
      }

      if (fornaxHub === 'any') {
        for (const m of fornaxBountiesConfig.highlightedMissions) {
          pushFornaxMission('any', m)
        }
        for (const sub of hubKeys) {
          const override = fornaxBountiesConfig.subFilters[sub].highlightedMissions
          if (override && override.length > 0) {
            for (const m of override) pushFornaxMission(sub, m)
          }
          for (const r of fornaxBountiesConfig.subFilters[sub].focusRewards) {
            pushFornaxReward(sub, r)
          }
        }
      } else {
        const resolved = resolveInheritedMissionList(
          fornaxBountiesConfig.highlightedMissions,
          fornaxBountiesConfig.subFilters[fornaxHub].highlightedMissions,
        )
        for (const m of resolved.effective) pushFornaxMission(fornaxHub, m)
        for (const r of fornaxBountiesConfig.subFilters[fornaxHub].focusRewards) {
          pushFornaxReward(fornaxHub, r)
        }
      }

      if (items.length === 0) return null
      return {
        sourceLabel: '熔城赏金关注目标',
        hint: '含高亮任务与关注奖励，点选填入或一键全部添加',
        items,
      }
    }

    if (category === 'plainBounty') {
      const items: Array<{
        key: string
        chipLabel: string
        draft: AlertRuleDraft
        applyToForm: () => void
      }> = []
      const seen = new Set<string>()
      const subKeys: ReadonlyArray<Exclude<PlainBountyFilterPlain, 'any'>> =
        plainFilter === 'any' ? ['cetus', 'solaris', 'deimos'] : [plainFilter]

      const pushPlainMission = (
        targetPlain: PlainBountyFilterPlain,
        mission: string,
      ) => {
        const sig = `m:${targetPlain}:${mission}`
        if (seen.has(sig)) return
        seen.add(sig)
        const draft: AlertRuleDraft = {
          category: 'plainBounty',
          enabled: true,
          label: '',
          plain: targetPlain,
          tier: plainTier,
          bountyRot,
          vaultRot: targetPlain === 'deimos' ? vaultRot : 'any',
          missionType: mission,
          rewardKeyword: '',
          ...soundPatch,
        }
        items.push({
          key: sig,
          chipLabel:
            targetPlain === 'any'
              ? mission
              : `${PLAIN_BOUNTY_PLAIN_LABELS[targetPlain]} · ${mission}`,
          draft,
          applyToForm: () => {
            setPlainFilter(targetPlain)
            setPlainMissionType(mission)
          },
        })
      }

      if (plainFilter === 'any') {
        for (const m of plainBountiesConfig.highlightedMissions) {
          pushPlainMission('any', m)
        }
        for (const sub of subKeys) {
          const override = plainBountiesConfig.subFilters[sub].highlightedMissions
          if (override && override.length > 0) {
            for (const m of override) pushPlainMission(sub, m)
          }
        }
      } else {
        const resolved = resolveInheritedMissionList(
          plainBountiesConfig.highlightedMissions,
          plainBountiesConfig.subFilters[plainFilter].highlightedMissions,
        )
        for (const m of resolved.effective) pushPlainMission(plainFilter, m)
      }

      for (const sub of subKeys) {
        for (const reward of plainBountiesConfig.subFilters[sub].focusRewards) {
          const trimmed = reward.trim()
          if (!trimmed) continue
          const sig = `r:${sub}:${trimmed}`
          if (seen.has(sig)) continue
          seen.add(sig)
          const safeTier: PlainBountyTier =
            (plainTier === 'narmer' && sub === 'deimos') ||
            (plainTier === 'vault' && (sub === 'cetus' || sub === 'solaris'))
              ? 'any'
              : plainTier
          const draft: AlertRuleDraft = {
            category: 'plainBounty',
            enabled: true,
            label: '',
            plain: sub,
            tier: safeTier,
            bountyRot,
            vaultRot: sub === 'deimos' ? vaultRot : 'any',
            rewardKeyword: trimmed,
            ...soundPatch,
          }
          items.push({
            key: sig,
            chipLabel: `${PLAIN_BOUNTY_PLAIN_LABELS[sub]} · 掉落:${trimmed}`,
            draft,
            applyToForm: () => {
              setPlainFilter(sub)
              setRewardKeyword(trimmed)
            },
          })
        }
      }

      if (items.length === 0) return null
      return {
        sourceLabel: '平原赏金关注目标',
        hint: '含高亮任务与关注奖励，点选填入或一键全部添加',
        items,
      }
    }

    return null
  }, [
    arbitrationFilterTargets,
    areaBountiesConfig.highlightedMissions,
    areaBountiesConfig.subFilters,
    areaFilter,
    areaTier,
    bountyRot,
    category,
    challengeKeyword,
    editingRule,
    excludedChallenges,
    fissureHighlightedMissions,
    fissureMode,
    fornaxBountiesConfig.highlightedMissions,
    fornaxBountiesConfig.subFilters,
    fornaxChallengeKeyword,
    fornaxExcludedChallenges,
    fornaxHub,
    fornaxTier,
    hexAlly,
    nodeKey,
    onlyAntivirus,
    plainBountiesConfig.highlightedMissions,
    plainBountiesConfig.subFilters,
    plainFilter,
    plainTier,
    planetKey,
    ruleSoundPreset,
    starChart,
    tierCode,
    vaultRot,
  ])

  const fornaxTierSelectOptions = useMemo<GlideSelectOption<FornaxBountyTier>[]>(
    () =>
      (['any', 'highest', 'high', '1', '2', '3', '4'] as const).map((tier) => ({
        value: tier,
        label: FORNAX_BOUNTY_TIER_LABELS[tier],
      })),
    [],
  )

  const fornaxMissionSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    const set = new Set<string>(['歼灭', '防御', '生存', '中断', '元素转换', '捕获'])
    const hubs = [
      fornaxBounties.casino,
      fornaxBounties.docks,
      fornaxBounties.junkyard,
    ]
    for (const h of hubs) {
      for (const item of h.items) {
        if (item.missionType) set.add(item.missionType)
      }
    }
    return [
      { value: 'any', label: '不限' },
      ...sortMissionTypeLabels(set).map((m) => ({ value: m, label: m })),
    ]
  }, [fornaxBounties])

  const plainMissionSelectOptions = useMemo<SearchableSelectOption[]>(
    () => [
      { value: 'any', label: '不限' },
      ...sortMissionTypeLabels(COMMON_PLAIN_MISSION_TYPES).map((m) => ({
        value: m,
        label: m,
      })),
    ],
    [],
  )

  const vendorWeaponSelectOptions = useMemo<SearchableSelectOption[]>(() => {
    const list =
      vendorFilter === 'tenet'
        ? TENET_VENDOR_WEAPONS
        : vendorFilter === 'coda'
          ? CODA_VENDOR_WEAPONS
          : ALL_CORE_VENDOR_WEAPONS
    return [
      { value: 'any', label: '不限（任意武器）' },
      ...list.map((w) => {
        const zh = resolveVendorWeaponZhName(w.key, zhDict)
        return {
          value: w.key,
          label: zh,
          keywords: `${zh} ${w.key} ${w.fallbackZh}`,
          group: w.vendor === 'tenet' ? '信条（艾尔戈）' : '终幕（埃莉诺）',
        }
      }),
    ]
  }, [vendorFilter, zhDict])

  const vendorElementSelectOptions = useMemo<
    GlideSelectOption<ValenceElementId | 'any'>[]
  >(
    () => [
      { value: 'any', label: '不限元素' },
      ...VALENCE_ELEMENTS.map((e) => ({
        value: e.id,
        label: e.labelZh,
        tag: e.shortZh,
      })),
    ],
    [],
  )

  const incursionMissionSelectOptions = useMemo<SearchableSelectOption[]>(
    () => [
      { value: 'any', label: '不限（每日 5 项均提醒）' },
      ...sortMissionTypeLabels(COMMON_INCURSION_MISSIONS).map((m) => ({
        value: m,
        label: m,
      })),
    ],
    [],
  )

  const handleToggleSortieExcludedMission = (mission: string) => {
    setSortieExcludedMissions((prev) =>
      prev.includes(mission)
        ? prev.filter((item) => item !== mission)
        : [...prev, mission],
    )
  }

  const handlePreviewRuleSound = () => {
    const presetToPlay =
      ruleSoundPreset === 'default' ? globalSoundPreset : ruleSoundPreset
    void notifier.playSound({
      preset: presetToPlay,
      volume: globalVolume,
      muted: false,
    })
  }

  const currentWorldGroup =
    OPEN_WORLD_TARGET_GROUPS.find((g) => g.worldId === worldId) ??
    OPEN_WORLD_TARGET_GROUPS[0]

  const openWorldTargetSelectOptions = useMemo<
    GlideSelectOption<OpenWorldTargetKey>[]
  >(
    () =>
      currentWorldGroup.options.map((opt) => ({
        value: opt.key,
        label: opt.label,
        textValue: opt.label,
        tag: opt.targetState,
      })),
    [currentWorldGroup],
  )

  return (
    <form
      onSubmit={handleSubmit}
      className="min-w-0 space-y-4 rounded-[var(--radius-panel)] border border-[var(--accent-border)] bg-[var(--bg-panel)] p-3.5 shadow-2xs sm:p-4"
    >
      {/* 表单标题栏 */}
      <div className="flex items-center justify-between gap-2">
        <h4 className="wf-title-sub text-[var(--text-primary)]">
          {editingRule ? '编辑提醒' : '添加提醒'}
        </h4>
        <button
          type="button"
          onClick={onCancel}
          aria-label="收起规则表单"
          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 提醒类别切换（flex-wrap SelectChip 防溢出） */}
      <div className="space-y-1.5">
        <span className="block wf-meta font-semibold text-[var(--text-primary)]">
          提醒类别
        </span>
        <div
          role="radiogroup"
          aria-label="选择提醒类别"
          className="flex flex-wrap gap-1.5"
        >
          {CATEGORY_CHIP_ITEMS.map((item) => (
            <SelectChip
              key={item.value}
              size="sm"
              selected={category === item.value}
              onClick={() => handleCategorySwitch(item.value)}
            >
              <span className="inline-flex items-center gap-1">
                {item.icon}
                <span>{item.label}</span>
              </span>
            </SelectChip>
          ))}
        </div>
      </div>

      {/* 一键导入关注目标 / 高亮任务 / 关注奖励 */}
      {watchImportSpec && (
        <div className="space-y-2 rounded-[var(--radius-item)] border border-[var(--highlight-border)] bg-[var(--highlight-soft)] px-3 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <span className="wf-meta inline-flex items-center gap-1 font-semibold text-[var(--highlight-text)]">
                <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>从「{watchImportSpec.sourceLabel}」一键导入</span>
              </span>
              <p className="wf-micro mt-0.5 font-normal text-[var(--text-secondary)]">
                {watchImportSpec.hint}
              </p>
            </div>
            {onSaveBatch && (
              <button
                type="button"
                onClick={() =>
                  onSaveBatch(
                    watchImportSpec.items.map((item) => item.draft),
                    watchImportSpec.sourceLabel,
                  )
                }
                className="wf-meta inline-flex h-7 shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[var(--accent-solid)] px-2.5 font-semibold text-[var(--accent-on-solid)] transition-colors hover:bg-[var(--accent-solid-hover)]"
              >
                <Plus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>一键全部添加 ({watchImportSpec.items.length})</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {watchImportSpec.items.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={item.applyToForm}
                title={`点击将「${item.chipLabel}」填入下方表单`}
                className="wf-meta inline-flex max-w-full cursor-pointer items-center rounded-full border border-[var(--highlight-border)] bg-[var(--bg-card)] px-2.5 py-0.5 font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]"
              >
                <span className="truncate">{item.chipLabel}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 虚空裂缝 1. 模式 + 2. 遗物纪元 */}
      {category === 'fissure' && (
        <>
          <div className="space-y-1">
            <span className="block wf-meta font-semibold text-[var(--text-primary)]">
              1. 裂缝类别
            </span>
            <JellyRadio<FissureCategory | FilterAny>
              items={FISSURE_MODE_RADIO_ITEMS}
              value={fissureMode}
              onChange={handleFissureModeChange}
              size="sm"
              radius={999}
              swell={0.12}
              barge={4}
              gap={6}
              alignFlush
              ariaLabel="选择裂缝类别"
            />
          </div>

          <div className="space-y-1.5">
            <span className="block wf-meta font-semibold text-[var(--text-primary)]">
              2. 遗物类别
            </span>
            <div className="flex flex-wrap gap-1.5">
              <SelectChip
                size="sm"
                selected={tierCode === 'ANY'}
                onClick={() => handleTierChange('ANY')}
              >
                不限
              </SelectChip>
              {VOID_TIER_LIST.map((tier) => {
                const active = tierCode === tier.code
                const disabled =
                  fissureMode === 'void-storm' &&
                  VOID_STORM_DISABLED_TIERS.includes(tier.code)
                return (
                  <SelectChip
                    key={tier.code}
                    size="sm"
                    selected={active}
                    disabled={disabled}
                    title={
                      disabled
                        ? '虚空风暴不支持安魂 / 全能纪元'
                        : undefined
                    }
                    onClick={() =>
                      handleTierChange(active ? 'ANY' : tier.code)
                    }
                  >
                    {tier.name}
                  </SelectChip>
                )
              })}
            </div>
          </div>
        </>
      )}

      {/* 裂缝（3-5）与仲裁（1-3）：星球 → 任务类型 → 具体节点（紧凑可搜索下拉） */}
      {(category === 'fissure' || category === 'arbitration') && (
        <>
          {/* 星球 / 星域 */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={planetSelectId}
                className="wf-meta font-semibold text-[var(--text-primary)]"
              >
                {category === 'fissure' ? '3. 任务区域' : '1. 任务区域'}
              </label>
              {isStarChartLoading && (
                <span className="wf-meta inline-flex items-center gap-1 text-[var(--accent-text)]">
                  <Loader2 className="h-3 w-3 motion-safe:animate-spin" />
                  正在读取星图字典...
                </span>
              )}
              {starChartError && (
                <button
                  type="button"
                  onClick={onReloadStarChart}
                  className="wf-meta inline-flex cursor-pointer items-center gap-1 font-semibold text-[var(--status-danger-text)] hover:underline"
                >
                  <RefreshCw className="h-3 w-3" />
                  字典加载失败，点击重试
                </button>
              )}
            </div>

            <SearchableSelect
              id={planetSelectId}
              value={planetKey}
              options={planetSelectOptions}
              onChange={handlePlanetChange}
              placeholder="不限"
              ariaLabel="选择任务区域"
            />
          </div>

          {/* 任务类型（若已选星球，优先列出该星球存在的任务类型） */}
          <div className="space-y-1.5">
            <label
              htmlFor={missionSelectId}
              className="block wf-meta font-semibold text-[var(--text-primary)]"
            >
              {category === 'fissure' ? '4. 任务类型' : '2. 任务类型'}
            </label>
            <SearchableSelect
              id={missionSelectId}
              value={missionType}
              options={missionSelectOptions}
              onChange={(nextVal) =>
                handleMissionTypeChange(nextVal as MissionTypeKey | FilterAny)
              }
              placeholder="不限"
              ariaLabel="选择任务类型"
            />
          </div>

          {/* 具体节点（紧凑下拉框，仅在选择了具体星球时启用，自动按「星球 + 任务类型」交集过滤） */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={nodeSelectId}
                className="wf-meta font-semibold text-[var(--text-primary)]"
              >
                {category === 'fissure' ? '5. 具体节点' : '3. 具体节点'}
                {selectedPlanetOption
                  ? `（${selectedPlanetOption.planetName}）`
                  : ''}
              </label>
              {nodeKey !== 'ANY' && (
                <button
                  type="button"
                  onClick={() => setNodeKey('ANY')}
                  className="wf-meta cursor-pointer font-semibold text-[var(--accent-text)] hover:underline"
                >
                  重置为不限
                </button>
              )}
            </div>

            <SearchableSelect
              id={nodeSelectId}
              disabled={isNodeSelectDisabled}
              value={isNodeSelectDisabled ? '' : nodeKey}
              options={nodeSelectOptions}
              onChange={(nextVal) => setNodeKey(nextVal || 'ANY')}
              placeholder={
                isNodeSelectDisabled
                  ? nodeDisabledHint
                  : intersectingPlanetNodes[0]
                    ? `搜索节点或任务（如 ${intersectingPlanetNodes[0].nodeName}）`
                    : '不限'
              }
              ariaLabel={`${selectedPlanetOption?.planetName ?? ''}具体节点`}
              emptyText={
                intersectingPlanetNodes.length === 0
                  ? `${selectedPlanetOption?.planetName ?? '当前星球'}暂无默认匹配该任务类型的节点`
                  : '无匹配节点'
              }
            />
          </div>

          {category === 'arbitration' && (
            <div className="space-y-1.5">
              <label
                htmlFor={arbitrationFactionSelectId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                4. 阵营
              </label>
              <SearchableSelect
                id={arbitrationFactionSelectId}
                value={arbitrationFaction}
                options={ARBITRATION_FACTION_OPTIONS}
                onChange={(nextVal) => setArbitrationFaction(nextVal || 'ANY')}
                placeholder="不限"
                ariaLabel="选择仲裁阵营"
              />
            </div>
          )}
        </>
      )}

      {/* 世界状态专属：5 个世界（含扎里曼）+ 目标状态 + 提前分钟数 */}
      {category === 'openWorld' && (
        <>
          <div className="space-y-1.5">
            <span className="block wf-meta font-semibold text-[var(--text-primary)]">
              世界状态
            </span>
            <div className="flex flex-wrap gap-1.5">
              {OPEN_WORLD_TARGET_GROUPS.map((group) => (
                <SelectChip
                  key={group.worldId}
                  size="sm"
                  selected={worldId === group.worldId}
                  onClick={() => handleOpenWorldChange(group.worldId)}
                >
                  {group.worldName}
                </SelectChip>
              ))}
            </div>
          </div>

          {worldId === 'duviri' ? (
            <>
              <div className="space-y-1.5">
                <span className="block wf-meta font-semibold text-[var(--text-primary)]">
                  浮岛目标
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {DUVIRI_ISLAND_OPTIONS.map((opt) => (
                    <SelectChip
                      key={opt.key}
                      size="sm"
                      selected={duviriIslands.includes(opt.key)}
                      onClick={() => handleToggleDuviriIsland(opt.key)}
                    >
                      {opt.label}
                    </SelectChip>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block wf-meta font-semibold text-[var(--text-primary)]">
                  复眠情绪
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {DUVIRI_MOOD_OPTIONS.map((opt) => (
                    <SelectChip
                      key={opt.key}
                      size="sm"
                      selected={duviriMoods.includes(opt.key)}
                      onClick={() => handleToggleDuviriMood(opt.key)}
                    >
                      {opt.label}
                    </SelectChip>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <label
                htmlFor={targetStateSelectId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                {worldId === 'zariman' ? '目标派系' : '目标状态'}
              </label>
              <GlideSelect<OpenWorldTargetKey>
                id={targetStateSelectId}
                options={openWorldTargetSelectOptions}
                value={targetKey}
                onChange={(nextKey) => setTargetKey(nextKey)}
                accentColor="var(--accent)"
                radius={8}
                size="md"
                fullWidth
                ariaLabel="选择世界状态目标"
              />
            </div>
          )}

          {worldId !== 'zariman' && (
            <div className="space-y-1.5">
              <label
                htmlFor={leadInputId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                提前提醒分钟数
              </label>
              <div className="flex flex-wrap items-center gap-1.5">
                {(worldId === 'duviri'
                  ? DUVIRI_LEAD_MINUTE_PRESETS
                  : LEAD_MINUTE_PRESETS
                ).map((presetMin) => {
                  const active = leadMinutes === presetMin
                  return (
                    <SelectChip
                      key={presetMin}
                      size="sm"
                      selected={active}
                      onClick={() => setLeadMinutes(presetMin)}
                      className="tabular-nums"
                    >
                      {presetMin === 0 ? '到达即提醒' : `提前 ${presetMin} 分钟`}
                    </SelectChip>
                  )
                })}
                <div className="wf-body inline-flex items-center gap-1 rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1">
                  <input
                    id={leadInputId}
                    type="number"
                    min={worldId === 'duviri' ? 0 : 1}
                    max={60}
                    value={leadMinutes}
                    onChange={(e) => setLeadMinutes(Number(e.target.value))}
                    className="w-10 bg-transparent text-center font-semibold text-[var(--text-primary)] outline-none tabular-nums"
                  />
                  <span className="text-[var(--text-secondary)]">分钟</span>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* 区域赏金专属 */}
      {category === 'areaBounty' && (
        <>
          <div className="space-y-1">
            <span className="block wf-meta font-semibold text-[var(--text-primary)]">
              赏金区域
            </span>
            <JellyRadio<AreaBountyFilterArea>
              items={AREA_BOUNTY_RADIO_ITEMS}
              value={areaFilter}
              onChange={handleAreaFilterChange}
              size="sm"
              radius={999}
              swell={0.12}
              barge={4}
              gap={6}
              alignFlush
              ariaLabel="选择赏金区域"
            />
          </div>

          {/* 紧凑双列：赏金档次（GlideSelect）+ 任务类型（SearchableSelect） */}
          <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor={areaTierSelectId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                赏金档次
              </label>
              <GlideSelect<AreaBountyTier>
                id={areaTierSelectId}
                options={areaTierSelectOptions}
                value={areaTier}
                onChange={setAreaTier}
                disabled={areaFilter === 'hex' && onlyAntivirus}
                showTags={false}
                accentColor="var(--accent)"
                radius={8}
                size="md"
                fullWidth
                ariaLabel="选择区域赏金档次"
              />
            </div>

            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor={areaMissionSelectId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                任务类型
              </label>
              <SearchableSelect
                id={areaMissionSelectId}
                value={areaMissionType}
                options={areaMissionSelectOptions}
                onChange={(nextVal) => setAreaMissionType(nextVal || 'any')}
                placeholder="不限"
                ariaLabel="选择区域赏金任务类型"
              />
            </div>
          </div>

          {areaFilter === 'hex' && (
            <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
              <div className="min-w-0 space-y-1.5">
                <label
                  htmlFor={hexAllySelectId}
                  className="block wf-meta font-semibold text-[var(--text-primary)]"
                >
                  原型战甲队友
                </label>
                <GlideSelect<string>
                  id={hexAllySelectId}
                  options={hexAllySelectOptions}
                  value={hexAlly}
                  onChange={setHexAlly}
                  accentColor="var(--accent)"
                  radius={8}
                  size="md"
                  fullWidth
                  ariaLabel="选择 1999 原型战甲队友"
                />
              </div>

              <div className="min-w-0 space-y-1.5">
                <span className="block wf-meta font-semibold text-[var(--text-primary)]">
                  特殊筛选
                </span>
                <div className="flex h-9 items-center justify-between gap-2 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3">
                  <span className="wf-body font-semibold text-[var(--text-primary)]">
                    仅杀毒赏金
                  </span>
                  <FlipSwitch
                    size="sm"
                    checked={onlyAntivirus}
                    onChange={setOnlyAntivirus}
                    ariaLabel="仅匹配 1999 杀毒赏金"
                  />
                </div>
              </div>
            </div>
          )}

          {/* 满宽挑战条件（SearchableSelect，按区域动态联动） */}
          <div className="space-y-1.5">
            <label
              htmlFor={challengeSelectId}
              className="block wf-meta font-semibold text-[var(--text-primary)]"
            >
              挑战条件
            </label>
            <SearchableSelect
              id={challengeSelectId}
              value={challengeKeyword}
              options={areaChallengeSelectOptions}
              onChange={handleChallengeKeywordChange}
              placeholder="不限"
              ariaLabel="选择区域赏金挑战条件"
              emptyText="无匹配挑战条件"
            />
          </div>

          {/* 排除挑战条件（多选排除，防刷到拖时间挑战） */}
          <div className="space-y-1.5">
            <label
              htmlFor={excludeChallengeSelectId}
              className="block wf-meta font-semibold text-[var(--text-primary)]"
            >
              排除挑战条件
            </label>
            <SearchableSelect
              id={excludeChallengeSelectId}
              value=""
              options={excludeChallengeSelectOptions}
              onChange={handleAddExcludedChallenge}
              placeholder="选择要排除的挑战（可多选）"
              ariaLabel="选择要排除的区域赏金挑战条件"
              emptyText="无可排除的挑战条件"
            />
            {excludedChallenges.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {excludedChallenges.map((item) => (
                  <span
                    key={item}
                    className="wf-badge max-w-full gap-1 bg-[var(--accent-soft)] pl-2.5 pr-1 text-[var(--accent-text)]"
                  >
                    <span className="truncate">{item}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveExcludedChallenge(item)}
                      aria-label={`移除排除挑战：${item}`}
                      className="inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--accent-text)] transition hover:bg-[var(--accent-soft-hover)]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={areaRewardInputId}
              className="block wf-meta font-semibold text-[var(--text-primary)]"
            >
              目标掉落关键词（选填）
            </label>
            <input
              id={areaRewardInputId}
              type="text"
              maxLength={64}
              value={areaRewardKeyword}
              onChange={(e) => setAreaRewardKeyword(e.target.value)}
              placeholder="留空不限（如 Gyre、阿耶精华、蓝图）"
              className="wf-body h-9 w-full rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
            />
          </div>
        </>
      )}

      {/* 熔城赏金专属（Tau 星系） */}
      {category === 'fornaxBounty' && (
        <>
          <div className="space-y-1">
            <span className="block wf-meta font-semibold text-[var(--text-primary)]">
              目标枢纽
            </span>
            <JellyRadio<FornaxBountyFilterHub>
              items={FORNAX_HUB_RADIO_ITEMS}
              value={fornaxHub}
              onChange={setFornaxHub}
              size="sm"
              radius={999}
              swell={0.12}
              barge={4}
              gap={6}
              alignFlush
              ariaLabel="选择熔城赏金枢纽"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor={fornaxTierSelectId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                赏金档次
              </label>
              <GlideSelect<FornaxBountyTier>
                id={fornaxTierSelectId}
                options={fornaxTierSelectOptions}
                value={fornaxTier}
                onChange={setFornaxTier}
                showTags={false}
                accentColor="var(--accent)"
                radius={8}
                size="md"
                fullWidth
                ariaLabel="选择熔城赏金档次"
              />
            </div>

            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor={fornaxMissionSelectId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                任务类型
              </label>
              <SearchableSelect
                id={fornaxMissionSelectId}
                value={fornaxMissionType}
                options={fornaxMissionSelectOptions}
                onChange={(nextVal) => setFornaxMissionType(nextVal || 'any')}
                placeholder="不限"
                ariaLabel="选择熔城赏金任务类型"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor={fornaxRewardInputId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                目标掉落（选填）
              </label>
              <input
                id={fornaxRewardInputId}
                type="text"
                maxLength={64}
                value={fornaxRewardKeyword}
                onChange={(e) => setFornaxRewardKeyword(e.target.value)}
                placeholder="如 Brysko、阿耶精华"
                className="wf-body h-9 w-full rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
            </div>

            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor={fornaxChallengeInputId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                挑战关键词（选填）
              </label>
              <input
                id={fornaxChallengeInputId}
                type="text"
                maxLength={64}
                value={fornaxChallengeKeyword}
                onChange={(e) => setFornaxChallengeKeyword(e.target.value)}
                placeholder="留空不限"
                className="wf-body h-9 w-full rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
              />
            </div>
          </div>
        </>
      )}

      {/* 平原赏金专属 */}
      {category === 'plainBounty' && (
        <>
          <div className="space-y-1">
            <span className="block wf-meta font-semibold text-[var(--text-primary)]">
              目标平原
            </span>
            <JellyRadio<PlainBountyFilterPlain>
              items={PLAIN_BOUNTY_RADIO_ITEMS}
              value={plainFilter}
              onChange={handlePlainFilterChange}
              size="sm"
              radius={999}
              swell={0.12}
              barge={4}
              gap={6}
              alignFlush
              ariaLabel="选择目标平原"
            />
          </div>

          {/* 紧凑双列：赏金档次（GlideSelect）+ 目标奖励/关键词（SearchableSelect） */}
          <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor={plainTierSelectId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                赏金档次
              </label>
              <GlideSelect<PlainBountyTier>
                id={plainTierSelectId}
                options={plainTierSelectOptions}
                value={plainTier}
                onChange={setPlainTier}
                showTags={false}
                accentColor="var(--accent)"
                radius={8}
                size="md"
                fullWidth
                ariaLabel="选择平原赏金档次"
              />
            </div>

            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor={rewardSelectId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                目标奖励 / 关键词
              </label>
              <SearchableSelect
                id={rewardSelectId}
                value={rewardKeyword}
                options={plainRewardSelectOptions}
                onChange={setRewardKeyword}
                placeholder="不限"
                ariaLabel="选择平原赏金目标奖励"
                emptyText="无匹配奖励项"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={plainMissionSelectId}
              className="block wf-meta font-semibold text-[var(--text-primary)]"
            >
              任务类型（选填）
            </label>
            <SearchableSelect
              id={plainMissionSelectId}
              value={plainMissionType}
              options={plainMissionSelectOptions}
              onChange={(nextVal) => setPlainMissionType(nextVal || 'any')}
              placeholder="不限"
              ariaLabel="选择平原赏金任务类型"
            />
          </div>

          <div className="space-y-1">
            <span className="block wf-meta font-semibold text-[var(--text-primary)]">
              赏金轮次
            </span>
            <JellyRadio<BountyRotationFilter>
              items={ROTATION_RADIO_ITEMS}
              value={bountyRot}
              onChange={setBountyRot}
              size="sm"
              radius={999}
              swell={0.12}
              barge={4}
              gap={6}
              alignFlush
              ariaLabel="选择赏金轮次"
            />
          </div>

          {plainFilter === 'deimos' && (
            <div className="space-y-1">
              <span className="block wf-meta font-semibold text-[var(--text-primary)]">
                隔离库轮次
              </span>
              <JellyRadio<BountyRotationFilter>
                items={ROTATION_RADIO_ITEMS}
                value={vaultRot}
                onChange={setVaultRot}
                size="sm"
                radius={999}
                swell={0.12}
                barge={4}
                gap={6}
                alignFlush
                ariaLabel="选择火卫二隔离库轮次"
              />
            </div>
          )}
        </>
      )}

      {/* 武器数值轮换专属（信条 / 终幕） */}
      {category === 'vendorWeapon' && (
        <>
          <div className="space-y-1">
            <span className="block wf-meta font-semibold text-[var(--text-primary)]">
              目标商店
            </span>
            <JellyRadio<VendorWeaponFilterVendor>
              items={VENDOR_FILTER_RADIO_ITEMS}
              value={vendorFilter}
              onChange={(next) => {
                setVendorFilter(next)
                setVendorWeaponKey('any')
              }}
              size="sm"
              radius={999}
              swell={0.12}
              barge={4}
              gap={6}
              alignFlush
              ariaLabel="选择武器商店"
            />
          </div>

          <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor={vendorWeaponSelectId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                指定武器
              </label>
              <SearchableSelect
                id={vendorWeaponSelectId}
                value={vendorWeaponKey}
                options={vendorWeaponSelectOptions}
                onChange={(nextVal) => setVendorWeaponKey(nextVal || 'any')}
                placeholder="不限（任意武器）"
                ariaLabel="选择指定商店武器"
              />
            </div>

            <div className="min-w-0 space-y-1.5">
              <label
                htmlFor={vendorElementSelectId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                指定元素
              </label>
              <GlideSelect<ValenceElementId | 'any'>
                id={vendorElementSelectId}
                options={vendorElementSelectOptions}
                value={vendorElement}
                onChange={setVendorElement}
                accentColor="var(--accent)"
                radius={8}
                size="md"
                fullWidth
                ariaLabel="选择武器元素"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block wf-meta font-semibold text-[var(--text-primary)]">
              最低效价门槛
            </span>
            <div className="flex flex-wrap gap-1.5">
              {VENDOR_WEAPON_VALENCE_OPTIONS.map((pct) => (
                <SelectChip
                  key={pct}
                  size="sm"
                  selected={vendorMinValence === pct}
                  onClick={() => setVendorMinValence(pct)}
                  className="tabular-nums"
                >
                  {pct === 0 ? '不限' : pct >= 60 ? '60% 满效价' : `≥${pct}%`}
                </SelectChip>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2">
            <span className="wf-body font-semibold text-[var(--text-primary)]">
              自动忽略已满 60% 图鉴武器
            </span>
            <FlipSwitch
              size="sm"
              checked={vendorIgnoreMaxed}
              onChange={setVendorIgnoreMaxed}
              ariaLabel="自动忽略已满 60% 的武器"
            />
          </div>
        </>
      )}

      {/* 钢铁之路侵袭专属 */}
      {category === 'incursion' && (
        <>
          <div className="space-y-1.5">
            <label
              htmlFor={incursionMissionSelectId}
              className="block wf-meta font-semibold text-[var(--text-primary)]"
            >
              目标任务类型
            </label>
            <SearchableSelect
              id={incursionMissionSelectId}
              value={incursionMissionType}
              options={incursionMissionSelectOptions}
              onChange={(nextVal) => setIncursionMissionType(nextVal || 'any')}
              placeholder="不限（每日 5 项均提醒）"
              ariaLabel="选择钢铁侵袭任务类型"
            />
          </div>

          <div className="flex items-center justify-between gap-3 rounded-[var(--radius-item)] border border-[var(--border-hairline)] bg-[var(--bg-card)] px-3 py-2">
            <span className="wf-body font-semibold text-[var(--text-primary)]">
              仅在当日尚未打卡时提醒
            </span>
            <FlipSwitch
              size="sm"
              checked={incursionOnlyUnchecked}
              onChange={setIncursionOnlyUnchecked}
              ariaLabel="仅在当日尚未打卡时提醒"
            />
          </div>
        </>
      )}

      {/* 每日突击专属 */}
      {category === 'sortie' && (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="wf-meta font-semibold text-[var(--text-primary)]">
              排除任务类型（留空则每日刷新即提醒）
            </span>
            {sortieExcludedMissions.length > 0 && (
              <button
                type="button"
                onClick={() => setSortieExcludedMissions([])}
                className="wf-meta cursor-pointer font-semibold text-[var(--accent-text)] hover:underline"
              >
                清空排除
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {SORTIE_EXCLUDABLE_MISSIONS.map((m) => (
              <SelectChip
                key={m}
                size="sm"
                selected={sortieExcludedMissions.includes(m)}
                onClick={() => handleToggleSortieExcludedMission(m)}
              >
                排除 {m}
              </SelectChip>
            ))}
          </div>
        </div>
      )}

      {/* 周常催办专属 */}
      {category === 'weeklyTodo' && (
        <>
          <div className="space-y-1.5">
            <span className="block wf-meta font-semibold text-[var(--text-primary)]">
              催办项目
            </span>
            <div className="flex flex-wrap gap-1.5">
              {WEEKLY_TODO_TARGET_OPTIONS.map((opt) => {
                const selected = weeklyTargets.includes(opt.key)
                const isLastSelected = selected && weeklyTargets.length <= 1
                return (
                  <SelectChip
                    key={opt.key}
                    size="sm"
                    selected={selected}
                    disabled={isLastSelected}
                    onClick={() => handleToggleWeeklyTarget(opt.key)}
                  >
                    {opt.label}
                  </SelectChip>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 min-[380px]:grid-cols-2">
            <div className="space-y-1.5">
              <label
                htmlFor={weeklyDaySelectId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                每周催办日
              </label>
              <GlideSelect<string>
                id={weeklyDaySelectId}
                options={weeklyDaySelectOptions}
                value={String(weeklyDayOfWeek)}
                onChange={(val) =>
                  setWeeklyDayOfWeek(Number(val) as WeeklyDayOfWeek)
                }
                accentColor="var(--accent)"
                radius={8}
                size="md"
                fullWidth
                ariaLabel="选择每周催办日"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={weeklyTimeInputId}
                className="block wf-meta font-semibold text-[var(--text-primary)]"
              >
                催办时刻（北京时间）
              </label>
              <input
                id={weeklyTimeInputId}
                type="time"
                value={weeklyTime}
                onChange={(e) => setWeeklyTime(e.target.value)}
                className="wf-body h-9 min-w-0 w-full rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 font-semibold text-[var(--text-primary)] outline-none tabular-nums focus:border-[var(--accent)]"
              />
            </div>
          </div>
        </>
      )}

      {/* 独立提示音（选填，默认跟随全局提示音） */}
      <div className="space-y-1.5">
        <label
          htmlFor={ruleSoundSelectId}
          className="flex items-center gap-1.5 wf-meta font-semibold text-[var(--text-primary)]"
        >
          <Music className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
          <span>独立提示音</span>
        </label>
        <div className="flex items-center gap-2">
          <GlideSelect<SoundPresetId | 'default'>
            id={ruleSoundSelectId}
            options={RULE_SOUND_OPTIONS}
            value={ruleSoundPreset}
            onChange={setRuleSoundPreset}
            accentColor="var(--accent)"
            radius={8}
            size="md"
            fullWidth
            ariaLabel="为该条提醒选择独立提示音"
          />
          <button
            type="button"
            onClick={handlePreviewRuleSound}
            title="试听该提醒的提示音"
            aria-label="试听提示音"
            className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[var(--radius-item)] border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] transition-colors hover:border-[var(--accent-border)] hover:text-[var(--accent-text)]"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
          </button>
        </div>
      </div>

      {/* 提醒名称（选填，留空沿用当前条件自动生成的规则名称） */}
      <div className="space-y-1.5">
        <label
          htmlFor={labelInputId}
          className="block wf-meta font-semibold text-[var(--text-primary)]"
        >
          提醒名称
        </label>
        <GhostCompleteInput
          id={labelInputId}
          value={label}
          onChange={setLabel}
          suggestions={nameSuggestions}
          maxLength={48}
          placeholder={`留空默认：${autoSummaryPreview}`}
        />
      </div>

      {/* 防刷屏校验提示：虚空裂缝不允许 5 项全为不限 */}
      {isFissureAllAnyInvalid && (
        <div
          role="alert"
          className="wf-status-warning-banner wf-meta flex items-start gap-2 rounded-[var(--radius-item)] border px-3 py-2"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-warning-dot)]" />
          <span>
            请至少在「裂缝类别、遗物类别、任务区域、任务类型、节点」中选择 1
            项具体过滤条件，避免同时匹配场上全部几十条裂缝造成刷屏。
          </span>
        </div>
      )}

      {isDuviriSelectionEmpty && (
        <div
          role="alert"
          className="wf-status-warning-banner wf-meta flex items-start gap-2 rounded-[var(--radius-item)] border px-3 py-2"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-warning-dot)]" />
          <span>请至少选择 1 项浮岛目标或复眠情绪。</span>
        </div>
      )}

      {/* 底部保存/取消按钮 */}
      <div className="flex items-center justify-end gap-2 border-t border-[var(--border-hairline)] pt-3">
        <button
          type="button"
          onClick={onCancel}
          className="wf-body cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-2 font-semibold text-[var(--text-secondary)] transition hover:bg-[var(--bg-panel-hover)] hover:text-[var(--text-primary)]"
        >
          取消
        </button>
        <button
          type="submit"
          disabled={isSubmitInvalid}
          className="wf-body inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent-solid)] px-5 py-2 font-semibold text-[var(--accent-on-solid)] shadow-2xs transition hover:bg-[var(--accent-solid-hover)] disabled:cursor-not-allowed disabled:opacity-55"
        >
          <Check className="h-3.5 w-3.5" />
          {editingRule ? '保存修改' : '保存并启用提醒'}
        </button>
      </div>
    </form>
  )
}
