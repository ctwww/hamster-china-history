// 汇总加载全部六幕二十五主站（以及扩展目录中的任何自定义站点）
import '../wardrobe.js';
import './act1.js';
import './act2.js';
import './act2/08-chibi.js';
import './act3-others.js';
import './act3/13-tang-changan.js';
import './act3/14-an-lushan.js';
import './act4.js';
import './act5.js';
import './act6/25-kaiguo.js';
import '../extensions/index.js';
import '../upgrades/index.js';
import '../events/index.js';
import {
  applyAllStationUpgrades,
  capturePreCastHotspotSnapshot,
  recordPostCastHotspotDelta,
} from '../upgrades/index.js';
import { applyAllStationCasts } from '../casts.js';
import { compileRegistry, registerGlossary } from '../../core/registry.js';
import { GLOSSARY } from '../glossary.js';

applyAllStationUpgrades();
capturePreCastHotspotSnapshot(compileRegistry());
applyAllStationCasts();
recordPostCastHotspotDelta(compileRegistry());
registerGlossary(GLOSSARY);
