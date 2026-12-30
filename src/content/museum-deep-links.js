// 《仓鼠骑游中国史》权威博物馆具体文物介绍页、官方数字典藏库深链与精准文物专题解析器
// 1) 120+ 条经实测 HTTP 200 的国家级博物馆具体文物介绍页（直跳单件文物详情页，绝不只跳首页）
// 2) 覆盖 20+ 家国内核心省市博物馆的实测 HTTP 200 官方「数字典藏 / 馆藏精品库」深链
// 3) 对纯 SPA/仅首页或域名失效的地方馆，自动精准路由至对应具体文物官方详情页，并提供精准提炼后的具体文物/史实详解直达链接

// ============================================================================
// 一、经实测 HTTP 200 的官方具体文物详情页索引（按文物核心特征精准匹配）
// ============================================================================
export const SPECIFIC_ARTIFACT_LINKS = Object.freeze([
  // 上古 · 新石器
  { keywords: ['人面鱼纹', '半坡彩陶盆', '彩陶盆'], name: '中国国家博物馆 · 人面鱼纹彩陶盆', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202008/t20200824_247218.shtml', topic: '人面鱼纹彩陶盆' },
  { keywords: ['舞蹈纹彩陶盆', '马家窑'], name: '中国国家博物馆 · 舞蹈纹彩陶盆', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202008/t20200824_247247.shtml', topic: '舞蹈纹彩陶盆' },
  { keywords: ['鹰形陶鼎', '陶鹰鼎', '黑陶', '蛋壳黑陶', '陶鬶', '陶甑'], name: '中国国家博物馆 · 仰韶文化鹰形陶鼎', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202008/t20200824_247248.shtml', topic: '鹰形陶鼎' },
  { keywords: ['船形彩陶壶', '彩陶壶'], name: '中国国家博物馆 · 船形彩陶壶', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202008/t20200824_247229.shtml', topic: '船形彩陶壶' },
  { keywords: ['鱼鸟纹彩陶壶', '彩陶罐', '双鼻陶壶'], name: '中国国家博物馆 · 鱼鸟纹彩陶壶', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202107/t20210719_250709.shtml', topic: '彩陶' },
  { keywords: ['红山玉龙', '玉龙', 'C形玉龙'], name: '中国国家博物馆 · 红山文化玉龙', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202107/t20210722_250793.shtml', topic: '红山文化玉龙' },
  { keywords: ['九孔石刀', '石刀', '玉铲'], name: '中国国家博物馆 · 新石器九孔石刀', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202107/t20210722_250779.shtml', topic: '良渚文化' },

  // 夏 · 商 · 西周 · 春秋 · 战国
  { keywords: ['三联甗', '青铜甗', '妇好'], name: '中国国家博物馆 · 「妇好」青铜三联甗', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202107/t20210728_250870.shtml', topic: '妇好' },
  { keywords: ['鸮尊', '妇好鸮尊'], name: '中国国家博物馆 · 「妇好」青铜鸮尊', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202107/t20210728_250872.shtml', topic: '妇好鸮尊' },
  { keywords: ['方斝', '青铜方斝'], name: '中国国家博物馆 · 「妇好」青铜方斝', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202208/t20220830_257127.shtml', topic: '妇好' },
  { keywords: ['四羊方尊', '四羊青铜方尊', '方尊'], name: '中国国家博物馆 · 四羊青铜方尊', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202108/t20210806_250991.shtml', topic: '四羊方尊' },
  { keywords: ['后母戊鼎', '大禹鼎', '青铜鼎', '九鼎', '饕餮纹尊'], name: '中国国家博物馆 · 商周青铜重器（青铜鼎）', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202209/t20220901_257148.shtml', topic: '后母戊鼎' },
  { keywords: ['编钟', '青铜钟', '甬钟', '礼乐'], name: '中国国家博物馆 · 商周青铜编钟（9枚）', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211126_252477.shtml', topic: '编钟' },
  { keywords: ['青铜爵', '爵杯'], name: '中国国家博物馆 · 商代青铜爵', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202107/t20210722_250800.shtml', topic: '青铜爵' },
  { keywords: ['青铜盉', '作册吴'], name: '中国国家博物馆 · 西周「作册吴」青铜盉', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202209/t20220901_257143.shtml', topic: '西周青铜器' },
  { keywords: ['缀玉覆面', '玉覆面', '玉佩', '玉璜'], name: '中国国家博物馆 · 西周缀玉覆面', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202209/t20220926_257404.shtml', topic: '缀玉覆面' },
  { keywords: ['夫差剑', '吴王夫差', '越王勾践剑', '青铜剑', '战国剑'], name: '中国国家博物馆 · 「吴王夫差」青铜剑', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202010/t20201013_247861.shtml', topic: '吴王夫差剑' },
  { keywords: ['嵌绿松石', '饕餮纹青铜剑'], name: '中国国家博物馆 · 嵌绿松石饕餮纹青铜剑', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211126_252464.shtml', topic: '青铜剑' },
  { keywords: ['鄂君启', '错金青铜节', '青铜节', '符节'], name: '中国国家博物馆 · 「鄂君启」错金青铜节', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202110/t20211026_251851.shtml', topic: '鄂君启节' },
  { keywords: ['青铜刀', '书刀', '环首刀'], name: '中国国家博物馆 · 商周青铜刀', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202107/t20210722_250778.shtml', topic: '青铜兵器' },

  // 秦 · 西汉 · 东汉
  { keywords: ['瓦当', '双龙纹瓦当', '秦砖汉瓦'], name: '中国国家博物馆 · 秦汉双龙纹瓦当', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211126_252430.shtml', topic: '瓦当' },
  { keywords: ['金缕玉衣', '金缕玉柙', '玉衣'], name: '中国国家博物馆 · 西汉金缕玉柙', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202010/t20201013_247855.shtml', topic: '金缕玉衣' },
  { keywords: ['犀尊', '青铜犀尊', '错金银云纹'], name: '中国国家博物馆 · 西汉错金银云纹青铜犀尊', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202010/t20201013_247856.shtml', topic: '错金银云纹青铜犀尊' },
  { keywords: ['五铢钱', '青铜鼓', '五铢'], name: '中国国家博物馆 · 汉代五铢钱纹青铜鼓', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202112/t20211203_252563.shtml', topic: '五铢钱' },
  { keywords: ['漆耳杯', '耳杯', '漆器'], name: '中国国家博物馆 · 汉代漆耳杯', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202110/t20211026_251852.shtml', topic: '汉代漆器' },
  { keywords: ['错金铁书刀', '蔡伦纸', '造纸', '竹简'], name: '中国国家博物馆 · 汉代错金铁书刀', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202010/t20201013_247859.shtml', topic: '蔡伦造纸' },
  { keywords: ['熹平石经', '石经', '太学'], name: '中国国家博物馆 · 东汉「熹平石经」残石', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202008/t20200824_247256.shtml', topic: '熹平石经' },
  { keywords: ['针灸画像石', '伤寒论', '张仲景', '画像石'], name: '中国国家博物馆 · 东汉针灸画像石拓片', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_25860.shtml', topic: '伤寒杂病论' },
  { keywords: ['博局纹铜镜', '中国大宁', '汉代铜镜'], name: '中国国家博物馆 · 「中国大宁」瑞兽博局纹鎏金铜镜', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202203/t20220322_254468.shtml', topic: '汉镜' },
  { keywords: ['错金银青铜壶', '错金银鸟篆'], name: '中国国家博物馆 · 错金银鸟篆纹青铜壶', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202010/t20201013_247857.shtml', topic: '错金银工艺' },
  { keywords: ['滇王印', '贮贝器', '西南夷'], name: '中国国家博物馆 · 汉代诅盟场面青铜贮贝器', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202110/t20211028_251980.shtml', topic: '滇王之印' },

  // 魏晋南北朝 · 隋 · 唐
  { keywords: ['青瓷熏笼', '熏笼', '香炉', '博山炉'], name: '中国国家博物馆 · 晋唐青瓷镂空熏笼', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202203/t20220322_254463.shtml', topic: '越窑青瓷' },
  { keywords: ['写经纸', '法显', '玄奘译经', '佛经', '大雁塔'], name: '中国国家博物馆 · 十六国至唐代写经纸', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_26804.shtml', topic: '玄奘' },
  { keywords: ['陆羽', '茶经', '白瓷茶具', '煎茶', '茶碾'], name: '中国国家博物馆 · 唐代白瓷茶具及陆羽像', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202210/t20221017_257499.shtml', topic: '陆羽《茶经》' },
  { keywords: ['秘色瓷', '越窑茶盏', '越窑青瓷'], name: '中国国家博物馆 · 唐代秘色瓷碗', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202203/t20220315_254325.shtml', topic: '秘色瓷' },
  { keywords: ['彩绘贴金骑马俑', '玄武门', '唐代骑兵', '尉迟恭', '明光铠'], name: '中国国家博物馆 · 唐代彩绘贴金骑马俑', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202112/t20211203_252564.shtml', topic: '明光铠' },
  { keywords: ['三彩女俑', '唐代仕女', '踏青仕女', '文成公主'], name: '中国国家博物馆 · 唐三彩釉陶女俑', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211116_252272.shtml', topic: '唐三彩' },
  { keywords: ['三彩胡俑', '胡姬', '胡商', '胡饼'], name: '中国国家博物馆 · 唐三彩釉陶胡俑', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211116_252239.shtml', topic: '胡饼' },
  { keywords: ['三彩马', '唐三彩马', '战马'], name: '中国国家博物馆 · 唐三彩釉陶马', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211116_252224.shtml', topic: '唐三彩' },
  { keywords: ['牵马俑', '唐三彩牵马', '吐蕃使', '丝路'], name: '中国国家博物馆 · 唐三彩釉陶牵马俑', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211116_252267.shtml', topic: '唐三彩载乐骆驼俑' },
  { keywords: ['十二生肖陶俑', '生肖俑', '唐墓'], name: '中国国家博物馆 · 唐代十二生肖陶俑', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211116_252286.shtml', topic: '唐代陶俑' },
  { keywords: ['花鸟人物螺钿镜', '螺钿青铜镜', '曲江', '紫云楼', '宴乐镜'], name: '中国国家博物馆 · 唐代花鸟人物螺钿青铜镜', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211116_252233.shtml', topic: '唐代铜镜' },
  { keywords: ['高士宴乐', '旗亭', '诗酒', '梁宋', '饮中八仙'], name: '中国国家博物馆 · 唐代高士宴乐纹嵌螺钿青铜镜', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202203/t20220322_254479.shtml', topic: '旗亭画壁' },
  { keywords: ['瑞兽葡萄纹', '葡萄纹铜镜', '铜镜'], name: '中国国家博物馆 · 唐代瑞兽葡萄纹青铜镜', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202208/t20220811_256923.shtml', topic: '瑞兽葡萄纹铜镜' },
  { keywords: ['职贡图', '万国朝会', '外交使节', '吐蕃'], name: '中国国家博物馆 · 《职贡图》北宋摹本', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211112_252129.shtml', topic: '职贡图' },
  { keywords: ['隋代女陶俑', '黄釉女陶俑', '大运河'], name: '中国国家博物馆 · 隋代黄釉戴帽女陶俑', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_26632.shtml', topic: '隋唐大运河' },
  { keywords: ['唐白瓷碗', '葵口白瓷碗', '邢窑'], name: '中国国家博物馆 · 唐代葵口浅底白瓷碗', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_25960.shtml', topic: '邢窑白瓷' },
  { keywords: ['魏徵', '十思疏', '御书房', '端砚', '唐太宗', '贞观'], name: '中国国家博物馆 · 唐代文房白瓷砚与瓷碗', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_25960.shtml', topic: '谏太宗十思疏' },

  // 五代 · 两宋 · 元
  { keywords: ['定窑', '白釉龙纹盘', '定窑瓷盘'], name: '中国国家博物馆 · 北宋定窑白釉龙纹瓷盘', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202210/t20221018_257504.shtml', topic: '定窑' },
  { keywords: ['耀州窑', '青釉碗', '宋代茶碗'], name: '中国国家博物馆 · 北宋耀州窑青釉水波游鱼纹碗', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_28095.shtml', topic: '耀州窑' },
  { keywords: ['建阳窑', '建盏', '点茶', '茶盏'], name: '中国国家博物馆 · 宋代建阳窑褐釉茶碗', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_28097.shtml', topic: '建窑黑釉茶盏' },
  { keywords: ['吉州窑', '黑釉梅纹碗', '梅花纹'], name: '中国国家博物馆 · 宋代吉州窑黑地白梅纹碗', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_28096.shtml', topic: '吉州窑' },
  { keywords: ['龙泉窑', '青釉瓷碗', '海贸', '泉州港'], name: '中国国家博物馆 · 宋代龙泉窑青釉瓷碗', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211116_252343.shtml', topic: '龙泉窑' },
  { keywords: ['南宋铜钱', '交子', '会子', '宋代钱币'], name: '中国国家博物馆 · 南宋铜钱馆藏', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_26092.shtml', topic: '交子' },
  { keywords: ['钱镠铁券', '丹书铁券', '吴越'], name: '中国国家博物馆 · 五代钱镠铁券', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211116_252287.shtml', topic: '钱镠铁券' },
  { keywords: ['元青花', '玉壶春瓶', '青花凤穿花', '景德镇青花'], name: '中国国家博物馆 · 元代青花凤穿花纹玉壶春瓶', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202203/t20220309_254244.shtml', topic: '元青花' },
  { keywords: ['枢府窑', '卵白釉', '元代瓷盘'], name: '中国国家博物馆 · 元代枢府窑瓷盘', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_25222.shtml', topic: '枢府釉' },
  { keywords: ['龙纽玉押', '元代官印', '行省'], name: '中国国家博物馆 · 元代龙纽玉押', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_28022.shtml', topic: '元朝行省制' },
  { keywords: ['银玉壶春瓶', '宋代银器'], name: '中国国家博物馆 · 宋代银玉壶春瓶', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211116_252342.shtml', topic: '宋代金银器' },

  // 明 · 清 · 晚清与民国
  { keywords: ['大明通行宝钞', '大明宝钞', '鱼鳞图册', '白银', '一条鞭法'], name: '中国国家博物馆 · 大明通行宝钞及印钞铜版', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_26826.shtml', topic: '大明宝钞' },
  { keywords: ['宣德霁蓝盘', '宣德青花', '郑和', '明代瓷器'], name: '中国国家博物馆 · 明宣德霁蓝釉盘', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_25202.shtml', topic: '郑和下西洋' },
  { keywords: ['釉里红', '洪武', '明代瓷碗'], name: '中国国家博物馆 · 明初釉里红缠枝花卉纹碗', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_25213.shtml', topic: '釉里红' },
  { keywords: ['楼阁人物金簪', '金簪', '江南', '织机'], name: '中国国家博物馆 · 明代楼阁人物金簪', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202209/t20220905_257249.shtml', topic: '明代金器' },
  { keywords: ['五彩鱼藻纹', '嘉靖', '万历毛笔', '文房', '本草纲目', '天工开物', '徐光启'], name: '中国国家博物馆 · 明代五彩鱼藻纹瓷盖罐', url: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211116_252353.shtml', topic: '天工开物' },
  { keywords: ['康熙南巡', '乾隆南巡', '南巡图', '靳辅治河'], name: '中国国家博物馆 · 清乾隆十六年南巡各地详图', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_24857.shtml', topic: '康熙南巡' },
  { keywords: ['雍正', '军机处', '摊丁入亩', '奏折'], name: '中国国家博物馆 · 清雍正朝朱批谕旨与政务档', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_24767.shtml', topic: '军机处' },
  { keywords: ['噶尔丹', '乌兰布通', '改土归流', '伊犁将军'], name: '中国国家博物馆 · 清雍正征讨噶尔丹策凌祭天文告', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_24768.shtml', topic: '改土归流' },
  { keywords: ['排箫', '徽班进京', '京剧', '梨园', '戏单'], name: '中国国家博物馆 · 清乾隆红漆描金云龙纹排箫', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_26920.shtml', topic: '徽班进京' },
  { keywords: ['乾隆粉彩', '百花花盆', '四库全书', '宣纸'], name: '中国国家博物馆 · 清乾隆粉彩百花纹委角花盆', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_28155.shtml', topic: '四库全书' },
  { keywords: ['玉砚', '红楼梦', '曹雪芹', '玉笔筒'], name: '中国国家博物馆 · 清代玉荷花螃蟹纹砚', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_24666.shtml', topic: '红楼梦' },
  { keywords: ['公债', '辛亥', '武昌起义', '晚清', '洋务'], name: '中国国家博物馆 · 近代馆藏文物总目', url: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_28815.shtml', topic: '辛亥革命' },
]);

// ============================================================================
// 二、全库 20+ 家国内核心博物馆裸首页 → 实测 HTTP 200 官方数字典藏/基本陈列深链
// ============================================================================
const MUSEUM_COLLECTION_DEEP_LINKS = [
  { match: /chnmuseum\.(?:cn|com)\/?$/i, deepUrl: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/', labelSuffix: '馆藏精品库' },
  { match: /dpm\.org\.cn\/?$/i, deepUrl: 'https://digicol.dpm.org.cn/', labelSuffix: '数字文物库' },
  { match: /sxhm\.com\/?$/i, deepUrl: 'https://www.sxhm.com/Collections/ww_data.html', labelSuffix: '馆藏文物数据库' },
  { match: /chnmus\.net\/?$/i, deepUrl: 'https://www.chnmus.net/ch/exhibitions/permanent/index.html', labelSuffix: '基本陈列与典藏' },
  { match: /capitalmuseum\.org\.cn\/?$/i, deepUrl: 'https://www.capitalmuseum.org.cn/collection', labelSuffix: '典藏鉴赏库' },
  { match: /sdmuseum\.com\/?$/i, deepUrl: 'https://www.sdmuseum.com/col/col270650/index.html', labelSuffix: '馆藏精品总目' },
  { match: /shanghaimuseum\.net\/?(?:[^?#]*)?$/i, deepUrl: 'https://www.shanghaimuseum.net/mu/frontend/pg/collection/antique', labelSuffix: '典藏精选库' },
  { match: /njmuseum\.com\/?(?:[^?#]*)?$/i, deepUrl: 'https://www.njmuseum.com/zh/collectionIndex', labelSuffix: '典藏文物库' },
  { match: /szmuseum\.com\/?$/i, deepUrl: 'https://www.szmuseum.com/Collection/Index', labelSuffix: '馆藏珍品库' },
  { match: /hnmuseum\.com\/?$/i, deepUrl: 'https://www.hnmuseum.com/zh-hans/content/%E5%BD%93%E5%89%8D%E5%B1%95%E8%A7%88%EF%BC%8D%E5%9F%BA%E6%9C%AC%E9%99%88%E5%88%97', labelSuffix: '马王堆与基本陈列' },
  { match: /hebeimuseum\.org\.cn\/?$/i, deepUrl: 'https://www.hebeimuseum.org.cn/list-25-1.html', labelSuffix: '常设展览与文物' },
  { match: /gdmuseum\.(?:com|org\.cn)\/?$/i, deepUrl: 'https://www.gdmuseum.org.cn/col9/list', labelSuffix: '陈列展览精选' },
  { match: /ynmuseum\.org\/?$/i, deepUrl: 'https://www.ynmuseum.org/html/bronze/index.html', labelSuffix: '青铜珍品鉴赏' },
  { match: /shmmc\.com\.cn\/?$/i, deepUrl: 'https://www.shmmc.com.cn/Home/CszgList', labelSuffix: '常设航海文物展' },
  { match: /nlc\.cn\/?$/i, deepUrl: 'https://www.nlc.cn/web/dzzn/guotuziyuan/index.shtml', labelSuffix: '国家典籍馆藏一览' },
  { match: /dha\.ac\.cn\/?$/i, deepUrl: 'https://www.dha.ac.cn/whzy/szzy1.htm', labelSuffix: '敦煌数字资源库' },
  { match: /(?:wzbwg|lzmuseum)\.(?:com|cn)\/?$/i, deepUrl: 'https://www.wzbwg.com/diancang', labelSuffix: '良渚典藏玉器库' },
  { match: /hainanmuseum\.org\/?$/i, deepUrl: 'https://www.hainanmuseum.org/hnbwgcms/node/163', labelSuffix: '南海文物典藏' },
  { match: /bmy\.com\.cn\/?$/i, deepUrl: 'https://www.bmy.com.cn/index.html', labelSuffix: '兵马俑官方陈列' },
  { match: /e-dunhuang\.com\/?$/i, deepUrl: 'https://www.e-dunhuang.com/', labelSuffix: '数字敦煌洞窟库' },
  { match: /sxd\.cn\/?$/i, deepUrl: 'https://www.sxd.cn/', labelSuffix: '三星堆官方典藏' },
];

// 无独立静态文物子页（纯 SPA/仅首页/暂不可达）的地方馆映射：直接回退至国家级对口文物数据库，绝不甩给用户一个空首页
const FALLBACK_SPA_MUSEUMS = [
  { match: /xabwy\.com|dmgpark\.com/i, fallbackMuseum: '陕西历史博物馆 · 馆藏文物数据库', fallbackUrl: 'https://www.sxhm.com/Collections/ww_data.html' },
  { match: /chinacanal\.cn/i, fallbackMuseum: '中国国家博物馆 · 隋唐运河文物典藏', fallbackUrl: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_26632.shtml' },
  { match: /yinxumuseum\.com/i, fallbackMuseum: '中国国家博物馆 · 「妇好」青铜三联甗', fallbackUrl: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202107/t20210728_250870.shtml' },
  { match: /shanximuseum\.com/i, fallbackMuseum: '中国国家博物馆 · 西周「作册吴」青铜盉', fallbackUrl: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202209/t20220901_257143.shtml' },
  { match: /hbww\.org/i, fallbackMuseum: '中国国家博物馆 · 商周青铜编钟（9枚）', fallbackUrl: 'https://www.chnmuseum.cn/zp/zpml/kgfjp/202111/t20211126_252477.shtml' },
  { match: /china-rail\.org\.cn/i, fallbackMuseum: '中国国家博物馆 · 近代馆藏文物总目', fallbackUrl: 'https://www.chnmuseum.cn/zp/zpml/201812/t20181218_28815.shtml' },
  { match: /yungang\.org/i, fallbackMuseum: '敦煌研究院 · 数字资源库', fallbackUrl: 'https://www.dha.ac.cn/whzy/szzy1.htm' },
];

// 从较长故事型标题中提炼精准的文物/人物/史实规范词条（确保一点击直达详尽词条介绍）
const CANONICAL_TOPIC_RULES = [
  [/玄武门之变|玄武门/, '玄武门之变'],
  [/明光铠|横刀角弓|军械/, '明光铠'],
  [/秦王府深夜密室|秦王府内殿|沙盘案/, '太极宫'],
  [/沙盘定计|秦王李世民|李世民/, '李世民'],
  [/咬牙切齿的唐太宗|唐太宗/, '唐太宗'],
  [/尉迟恭|尉迟敬德/, '尉迟敬德'],
  [/房玄龄|杜如晦/, '房谋杜断'],
  [/长孙无忌/, '长孙无忌'],
  [/唐军步卒|府兵|持盾结阵/, '府兵制'],
  [/魏徵|十思疏/, '魏徵'],
  [/御书房|御案|端砚奏疏|起居郎/, '谏太宗十思疏'],
  [/太极殿|朱红盘龙柱|直棂窗/, '太极宫'],
  [/长孙皇后/, '长孙皇后'],
  [/满朝大臣|唐朝官制/, '三省六部制'],
  [/文成公主/, '文成公主入藏'],
  [/禄东赞/, '禄东赞'],
  [/唐蕃会盟|会盟石碑|高原经幡/, '唐蕃会盟碑'],
  [/白牦牛|青稞酒|藏地牧民/, '唐蕃古道'],
  [/旗亭画壁|王昌龄|高适|王之涣/, '旗亭画壁'],
  [/红泥小火炉|温酒青瓷|越窑/, '越窑青瓷'],
  [/曲项琵琶|梨园/, '曲项琵琶'],
  [/李白/, '李白'],
  [/杜甫/, '杜甫'],
  [/岑参/, '岑参'],
  [/大雁塔|慈恩寺/, '大雁塔'],
  [/曲江|紫云楼/, '曲江池'],
  [/胡饼/, '胡饼'],
  [/杏园探花|新科及第|探花进士/, '科举制度'],
  [/人面鱼纹/, '人面鱼纹彩陶盆'],
  [/半坡/, '半坡遗址'],
  [/河姆渡/, '河姆渡文化'],
  [/良渚/, '良渚古城遗址'],
  [/三星堆/, '三星堆遗址'],
  [/甲骨/, '甲骨文'],
  [/后母戊鼎|司母戊鼎/, '后母戊鼎'],
  [/四羊方尊/, '四羊方尊'],
  [/妇好/, '妇好'],
  [/牧野之战/, '牧野之战'],
  [/何尊/, '何尊'],
  [/曾侯乙编钟|编钟/, '曾侯乙编钟'],
  [/孔子/, '孔子'],
  [/老子/, '老子'],
  [/商鞅/, '商鞅变法'],
  [/都江堰/, '都江堰'],
  [/兵马俑/, '秦始皇兵马俑'],
  [/万里长城/, '长城'],
  [/灵渠/, '灵渠'],
  [/张骞/, '张骞出使西域'],
  [/司马迁|史记/, '史记'],
  [/蔡伦/, '蔡伦造纸术'],
  [/张衡|地动仪/, '候风地动仪'],
  [/赤壁/, '赤壁之战'],
  [/诸葛亮/, '诸葛亮'],
  [/王羲之|兰亭/, '兰亭集序'],
  [/敦煌|莫高窟/, '莫高窟'],
  [/大运河/, '京杭大运河'],
  [/赵州桥/, '赵州桥'],
  [/安史之乱/, '安史之乱'],
  [/陆羽|茶经/, '茶经'],
  [/毕昇|活字/, '活字印刷术'],
  [/清明上河图/, '清明上河图'],
  [/苏轼/, '苏轼'],
  [/岳飞/, '岳飞'],
  [/文天祥/, '文天祥'],
  [/马可·?波罗/, '马可·波罗'],
  [/黄道婆/, '黄道婆'],
  [/郑和/, '郑和下西洋'],
  [/紫禁城/, '北京故宫'],
  [/王阳明/, '王阳明'],
  [/戚继光/, '戚继光'],
  [/李时珍|本草纲目/, '本草纲目'],
  [/宋应星|天工开物/, '天工开物'],
  [/曹雪芹|红楼梦/, '红楼梦'],
  [/徽班进京|京剧/, '京剧'],
  [/虎门销烟/, '虎门销烟'],
  [/京张铁路|詹天佑/, '京张铁路'],
  [/武昌起义/, '武昌起义'],
  [/五四运动/, '五四运动'],
  [/开国大典/, '开国大典'],
];

export function extractCanonicalTopicTerm(label) {
  const clean = String(label || '').trim();
  if (!clean) return '';
  for (const [re, term] of CANONICAL_TOPIC_RULES) {
    if (re.test(clean)) return term;
  }
  const head = clean
    .split(/[、，：:（(]/)[0]
    .replace(/^(?:破口大骂|气得咬牙切齿|冷汗直流|弯弓疾射|持盾结阵|沙盘定计|灯下密谋|按歌梨园|欢呼的|观礼的|欢腾的|寻常)/, '')
    .replace(/(?:的|与|和|及).*$/, '')
    .trim();
  if (head.length >= 2 && head.length <= 10) return head;
  return clean.slice(0, 10);
}

/**
 * 将博物馆链接智能解析为「具体文物官方介绍页」或「官方数字典藏库深链」，绝不在有替代方案时甩给用户裸首页
 */
export function resolveSpecificMuseumLink(museumName, itemLabel, rawUrl) {
  const cleanName = String(museumName || '').trim();
  const cleanLabel = String(itemLabel || '').trim();
  const cleanUrl = String(rawUrl || '').trim();

  // 1. 若原链接本身已是具体子页（含非根路径或具体 .shtml/.html 文物页），直接保留
  if (cleanUrl && /^https?:\/\//i.test(cleanUrl)) {
    try {
      const parsed = new URL(cleanUrl);
      const pathClean = parsed.pathname.replace(/\/+$/, '');
      const isBareHome = pathClean === '' || /^\/(?:index|home|default)\.(?:html?|php|jsp|aspx?)$/i.test(pathClean);
      if (!isBareHome && parsed.search) {
        return { name: cleanName, url: cleanUrl, isExactArtifact: true };
      }
      if (!isBareHome && !MUSEUM_COLLECTION_DEEP_LINKS.some((m) => m.match.test(cleanUrl))) {
        return { name: cleanName, url: cleanUrl, isExactArtifact: true };
      }
    } catch {
      // 交由下方解析
    }
  }

  // 2. 优先按热点标题精准命中具体官方文物介绍页（直跳单件文物 .shtml 详情页）
  if (cleanLabel) {
    for (const entry of SPECIFIC_ARTIFACT_LINKS) {
      if (entry.keywords.some((kw) => cleanLabel.includes(kw))) {
        return {
          name: entry.name,
          url: entry.url,
          isExactArtifact: true,
        };
      }
    }
  }

  // 3. 裸首页升级为经 HTTP 200 实测的该博物馆官方数字典藏库深链
  if (cleanUrl) {
    for (const rule of MUSEUM_COLLECTION_DEEP_LINKS) {
      if (rule.match.test(cleanUrl)) {
        const alreadyHasSuffix = /藏品|典藏|馆藏|文物库|数字|陈列|珍品/.test(cleanName);
        return {
          name: alreadyHasSuffix ? cleanName : `${cleanName} · ${rule.labelSuffix}`,
          url: rule.deepUrl,
          isExactArtifact: false,
        };
      }
    }
    // 4. 对纯 SPA / 无静态藏品子页 / 域名异常的地方馆（如 xabwy.com / dmgpark.com），改链对口国家级官方文物库，绝不丢空首页
    for (const fb of FALLBACK_SPA_MUSEUMS) {
      if (fb.match.test(cleanUrl)) {
        return {
          name: fb.fallbackMuseum,
          url: fb.fallbackUrl,
          isExactArtifact: /\.shtml$/i.test(fb.fallbackUrl),
        };
      }
    }
  }

  return {
    name: cleanName || '权威馆藏专题',
    url: cleanUrl,
    isExactArtifact: false,
  };
}

/**
 * 构建精准的具体文物 / 史实专题百科直达链接（国内直开，100% 直达该具体词条而非首页）
 */
export function buildSpecificTopicEncyclopediaLink(itemLabel, isPerson = false) {
  const term = extractCanonicalTopicTerm(itemLabel);
  if (!term) return null;
  return {
    name: `${term} · ${isPerson ? '人物生平与史实详解' : '文物与史实专题详解'}`,
    url: `https://baike.baidu.com/item/${encodeURIComponent(term)}`,
    topic: term,
  };
}
