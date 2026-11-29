# 白名单与备赛月份

`whitelist_catalog.json` 依次收录 2023 年报告列出的 84 项赛事，含 6 项高职赛事。RoboMaster 与 RoboCon 共用一个目录编号。两项“挑战杯”以及 RoboTac 分别保留各自编号。目录版本固定到这份报告，方便对照跨年度的比赛通知。[报告及附件](https://jw.muc.edu.cn/info/1020/1702.htm)

报名月份以昆明学院教务处整理的备赛月历为参考，比赛月份参考华东交通大学刊载的历届赛程，数模和电赛采用项目规格书给出的月份。跨年窗口按自然月份列出。赛事入口采用教务处目录及组委会网站。备赛月份只供浏览目录使用。[报名月历与网站](https://jwc.kmu.edu.cn/info/1020/2683.htm) · [历届赛程](https://ysxy.ecjtu.edu.cn/info/1063/4518.htm) · [赛事入口](https://jwc.jzmu.edu.cn/info/1207/2099.htm)

参考分级采用高校公开表中前六项为 A 的口径，并依照规格书将蓝桥杯列为 A，其余列为 B。具体认定以本校教务处最新目录为准。取得本校正式认定后，可以在 `school_tier_overrides.json` 中以目录 ID 为键填写 `national_a_ref` 或 `national_b_ref`。当前配置为空。[高校参考分级表](https://sxtj.hutb.edu.cn/u/cms/lxy/202508/23230033otwm.pdf)
