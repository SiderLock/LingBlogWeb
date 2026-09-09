<script setup lang="ts">
import { computed } from 'vue';
import {
  Sparkles,
  Home,
  FileText,
  BookOpen,
  Mail,
  Clock,
  Calendar,
  User,
  Settings,
  LogOut,
  Menu,
  X,
  Search,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  ArrowRight,
  ArrowLeft,
  ArrowDown,
  Plus,
  Minus,
  Edit,
  Trash2,
  Save,
  Upload,
  Download,
  Eye,
  EyeOff,
  Sun,
  Moon,
  Sunrise,
  Star,
  Heart,
  Share2,
  ExternalLink,
  Link2,
  Link,
  Image,
  Tag,
  Tags,
  Folder,
  File,
  Award,
  TrendingUp,
  Activity,
  BarChart3,
  PieChart,
  Users,
  MessageCircle,
  Bell,
  CheckCircle,
  AlertCircle,
  Info,
  XCircle,
  Check,
  AlertTriangle,
  HelpCircle,
  Loader2,
  RefreshCw,
  Code,
  Terminal,
  Cpu,
  Database,
  Cloud,
  Zap,
  Feather,
  Palette,
  Layers,
  Layout,
  Grid,
  List,
  Filter,
  SortAsc,
  SortDesc,
  MoreVertical,
  MoreHorizontal,
  Copy,
  Scissors,
  Clipboard,
  Package,
  ShoppingCart,
  CreditCard,
  DollarSign,
  Globe,
  MapPin,
  Navigation,
  Compass,
  Bookmark,
  Flag,
  Volume2,
  VolumeX,
  Play,
  Pause,
  SkipForward,
  SkipBack,
  FastForward,
  Rewind,
  Maximize,
  Minimize,
  ZoomIn,
  ZoomOut,
  Lock,
  Unlock,
  Key,
  Shield,
  AlertOctagon,
  ThumbsUp,
  ThumbsDown,
  Smile,
  Frown,
  Meh,
  Send,
  Inbox,
  Archive,
  Paperclip,
  AtSign,
  Hash,
  Phone,
  Video,
  Camera,
  Mic,
  MicOff,
  Monitor,
  Smartphone,
  Tablet,
  Watch,
  Cast,
  Printer,
  Wifi,
  WifiOff,
  Bluetooth,
  Battery,
  BatteryCharging,
  Power,
  RotateCw,
  RotateCcw,
  Repeat,
  Shuffle,
  Book,
  Briefcase,
  Coffee,
  Gift,
  Headphones,
  Mountain,
  Sunset,
  Type,
  AlignJustify,
  AlignLeft,
  History,
  PlusCircle,
  Rocket,
  Wrench,
  GitBranch,
  ShieldCheck,
  Command,
  PenTool,
  SunMoon,
  Disc,
  Images,
  Heading,
  Tv,
  Gamepad2,
  Table,
  Rows3,
  Columns3,
  Bold,
  Italic,
  Strikethrough,
  Quote,
  FileCode,
  ListOrdered,
  Undo2,
  Redo2,
} from '@lucide/vue';

interface Props {
  name: string;
  size?: number | string;
  color?: string;
  strokeWidth?: number;
  class?: string;
}

const props = withDefaults(defineProps<Props>(), {
  size: 20,
  strokeWidth: 1.85,
});

const iconMap: Record<string, any> = {
  // 装饰和特殊
  sparkles: Sparkles,
  sunrise: Sunrise,
  sunset: Sunset,
  mountain: Mountain,
  feather: Feather,
  
  // 导航
  home: Home,
  'file-text': FileText,
  'book-open': BookOpen,
  mail: Mail,
  clock: Clock,
  calendar: Calendar,
  user: User,
  settings: Settings,
  'log-out': LogOut,
  menu: Menu,
  x: X,
  
  // 搜索和过滤
  search: Search,
  filter: Filter,
  'sort-asc': SortAsc,
  'sort-desc': SortDesc,
  
  // 箭头和方向
  'chevron-right': ChevronRight,
  'chevron-left': ChevronLeft,
  'chevron-down': ChevronDown,
  'chevron-up': ChevronUp,
  'arrow-right': ArrowRight,
  'arrow-left': ArrowLeft,
  
  // 操作
  plus: Plus,
  minus: Minus,
  edit: Edit,
  trash: Trash2,
  save: Save,
  upload: Upload,
  download: Download,
  copy: Copy,
  scissors: Scissors,
  clipboard: Clipboard,
  
  // 可见性
  eye: Eye,
  'eye-off': EyeOff,
  
  // 主题
  sun: Sun,
  moon: Moon,
  
  // 社交和交互
  star: Star,
  heart: Heart,
  share: Share2,
  'external-link': ExternalLink,
  link: Link2,
  'link-2': Link,
  'message-circle': MessageCircle,
  send: Send,
  
  // 媒体
  image: Image,
  camera: Camera,
  video: Video,
  mic: Mic,
  'mic-off': MicOff,
  volume: Volume2,
  'volume-off': VolumeX,
  play: Play,
  pause: Pause,
  
  // 文件和文档
  tag: Tag,
  tags: Tags,
  folder: Folder,
  file: File,
  book: Book,
  paperclip: Paperclip,
  archive: Archive,
  
  // 数据和图表
  award: Award,
  'trending-up': TrendingUp,
  activity: Activity,
  'bar-chart': BarChart3,
  'pie-chart': PieChart,
  
  // 用户和组
  users: Users,
  
  // 通知和状态
  bell: Bell,
  'check-circle': CheckCircle,
  'alert-circle': AlertCircle,
  info: Info,
  'x-circle': XCircle,
  check: Check,
  'alert-triangle': AlertTriangle,
  'help-circle': HelpCircle,
  loader: Loader2,
  'refresh-cw': RefreshCw,
  
  // 社交媒体：@lucide/vue 不提供品牌字标，保留旧名称并使用通用图标降级。
  github: Code,
  twitter: Send,
  linkedin: Briefcase,
  instagram: Camera,
  facebook: Users,
  youtube: Play,
  
  // 开发
  code: Code,
  terminal: Terminal,
  cpu: Cpu,
  database: Database,
  cloud: Cloud,
  zap: Zap,
  
  // 设计
  palette: Palette,
  layers: Layers,
  layout: Layout,
  grid: Grid,
  list: List,
  
  // 更多
  'more-vertical': MoreVertical,
  'more-horizontal': MoreHorizontal,
  
  // 商务
  package: Package,
  'shopping-cart': ShoppingCart,
  'credit-card': CreditCard,
  'dollar-sign': DollarSign,
  briefcase: Briefcase,
  
  // 位置
  globe: Globe,
  'map-pin': MapPin,
  navigation: Navigation,
  compass: Compass,
  
  // 标记
  bookmark: Bookmark,
  flag: Flag,
  
  // 媒体控制
  'skip-forward': SkipForward,
  'skip-back': SkipBack,
  'fast-forward': FastForward,
  rewind: Rewind,
  repeat: Repeat,
  shuffle: Shuffle,
  
  // 视图
  maximize: Maximize,
  minimize: Minimize,
  'zoom-in': ZoomIn,
  'zoom-out': ZoomOut,
  
  // 安全
  lock: Lock,
  unlock: Unlock,
  key: Key,
  shield: Shield,
  'alert-octagon': AlertOctagon,
  
  // 反馈
  'thumbs-up': ThumbsUp,
  'thumbs-down': ThumbsDown,
  smile: Smile,
  frown: Frown,
  meh: Meh,
  
  // 通信
  inbox: Inbox,
  'at-sign': AtSign,
  hash: Hash,
  phone: Phone,
  
  // 设备
  cast: Cast,
  printer: Printer,
  monitor: Monitor,
  smartphone: Smartphone,
  tablet: Tablet,
  watch: Watch,
  
  // 连接
  wifi: Wifi,
  'wifi-off': WifiOff,
  bluetooth: Bluetooth,
  battery: Battery,
  'battery-charging': BatteryCharging,
  power: Power,
  
  // 旋转
  'rotate-cw': RotateCw,
  'rotate-ccw': RotateCcw,
  
  // 文本样式
  type: Type,
  'align-justify': AlignJustify,
  'align-left': AlignLeft,
  heading: Heading,
  
  // 表格
  table: Table,
  'rows-3': Rows3,
  'columns-3': Columns3,
  
  // 富文本编辑器工具栏
  bold: Bold,
  italic: Italic,
  strikethrough: Strikethrough,
  quote: Quote,
  'file-code': FileCode,
  'list-ordered': ListOrdered,
  undo: Undo2,
  redo: Redo2,
  
  // 其他
  history: History,
  'plus-circle': PlusCircle,
  'arrow-down': ArrowDown,
  rocket: Rocket,
  wrench: Wrench,
  'git-branch': GitBranch,
  'shield-check': ShieldCheck,
  command: Command,
  'pen-tool': PenTool,
  'sun-moon': SunMoon,
  disc: Disc,
  images: Images,
  tv: Tv,
  'gamepad-2': Gamepad2,
  
  // 生活
  coffee: Coffee,
  gift: Gift,
  headphones: Headphones,
};

const iconComponent = computed(() => {
  return iconMap[props.name] || AlertCircle;
});

const iconSize = computed(() => {
  return typeof props.size === 'number' ? props.size : parseInt(props.size);
});
</script>

<template>
  <component
    :is="iconComponent"
    :size="iconSize"
    :color="color"
    :stroke-width="strokeWidth"
    :class="['app-icon', props.class]"
  />
</template>

<style scoped>
.app-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  transition: all var(--transition-base);
  stroke-linecap: round;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
}
</style>
