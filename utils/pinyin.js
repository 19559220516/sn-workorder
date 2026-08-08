// utils/pinyin.js - 简易中文首字母提取
// 基于常见汉字 Unicode 编码范围分组，覆盖常用姓名用字

const LETTER_MAP = {
  A: '阿啊安昂奥澳艾爱哀挨埃',
  B: '巴把爸白百拜班办半包宝保堡报暴北贝本比必毕边卞波博伯柏卜不布步部',
  C: '才采蔡曹岑柴常昌长超朝陈成程池迟充冲初楚储褚传春从崔蔡岑',
  D: '达大戴代单但党邓狄迪刁丁东冬董杜段端多',
  E: '俄鄂恩而尔耳二',
  F: '发法凡范方房费分封冯凤佛夫福伏符付阜傅富复傅',
  G: '干甘高葛盖戈耿龚宫巩顾关管官光广桂郭国果',
  H: '哈海韩杭郝何和贺赫洪侯胡花华滑黄皇惠霍',
  J: '姬吉计纪季济冀家贾江姜蒋焦揭金靳晋经景静敬居鞠',
  K: '卡开凯康柯孔寇',
  L: '来兰蓝郎劳乐雷冷黎李里理力历立丽利励连廉梁廖林蔺凌刘柳龙楼卢鲁陆路吕罗骆',
  M: '马麦满毛茅梅蒙孟米宓苗明缪莫莫牟穆慕容',
  N: '那南倪年宁牛农',
  O: '欧区偶',
  P: '潘庞裴彭平朴蒲浦普',
  Q: '戚齐祁钱乔秦青丘邱秋裘曲瞿渠权全',
  R: '冉饶任荣容茹阮芮',
  S: '桑沙山商上邵申沈盛石史舒帅水斯司思宋苏隋孙索',
  T: '邰谈谭汤唐陶田佟童屠涂拓',
  W: '万汪王韦伟卫魏温文翁乌邬巫吴伍武武',
  X: '西门西席夏项向萧谢辛邢熊修徐许薛荀',
  Y: '闫严颜晏阳杨姚叶易尹应殷于余俞虞袁岳乐云恽',
  Z: '臧曾查翟詹张章赵甄郑钟仲周朱庄祝卓邹祖左',
}

function getFirstLetter(name) {
  if (!name) return '#'
  const first = name.charAt(0)
  // 英文字母直接返回大写
  if (/[a-zA-Z]/.test(first)) return first.toUpperCase()
  // 数字归为 #
  if (/[0-9]/.test(first)) return '#'

  for (const letter in LETTER_MAP) {
    if (LETTER_MAP[letter].includes(first)) return letter
  }
  return '#'
}

// 按首字母分组
function groupByLetter(list, nameKey = 'name') {
  const groups = {}
  list.forEach(item => {
    const letter = getFirstLetter(item[nameKey])
    if (!groups[letter]) groups[letter] = []
    groups[letter].push(item)
  })
  // 按字母顺序排序并返回数组
  const letters = Object.keys(groups).sort((a, b) => {
    if (a === '#') return 1
    if (b === '#') return -1
    return a.localeCompare(b)
  })
  return letters.map(letter => ({
    letter,
    list: groups[letter]
  }))
}

module.exports = { getFirstLetter, groupByLetter }
