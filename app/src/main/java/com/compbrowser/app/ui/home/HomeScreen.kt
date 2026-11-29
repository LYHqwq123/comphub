package com.compbrowser.app.ui.home

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.outlined.ArrowForward
import androidx.compose.material.icons.automirrored.outlined.OpenInNew
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.Refresh
import androidx.compose.material.icons.outlined.Settings
import androidx.compose.material.icons.outlined.TravelExplore
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.compbrowser.app.data.model.Competition
import com.compbrowser.app.data.model.CompetitionPlatform
import com.compbrowser.app.data.model.MatchedCompetition
import com.compbrowser.app.ui.browser.BrowserAddress

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HomeScreen(
    state: HomeState,
    onOpenUrl: (String) -> Unit,
    onRefresh: () -> Unit,
    onToggleProxy: () -> Unit,
    onProxySettings: () -> Unit,
) {
    var address by rememberSaveable { mutableStateOf("") }
    var selectedTab by rememberSaveable { mutableIntStateOf(0) }
    var addressError by rememberSaveable { mutableStateOf<String?>(null) }
    val loading = state.school.loading || state.provincial.loading || !state.ready
    val openAddress = {
        val url = BrowserAddress.normalize(address)
        if (url == null) addressError = "请输入有效的 HTTP 或 HTTPS 网址"
        else { addressError = null; onOpenUrl(url) }
    }
    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("竞赛浏览器", fontSize = 20.sp, fontWeight = FontWeight.SemiBold)
                        Text("COMPBROWSER", style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant, letterSpacing = 1.4.sp)
                    }
                },
                actions = {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text("校赛代理", style = MaterialTheme.typography.labelSmall)
                        Switch(checked = state.proxy.enabled, onCheckedChange = { onToggleProxy() },
                            enabled = state.ready && !state.proxyBusy, modifier = Modifier.size(48.dp, 32.dp))
                    }
                    IconButton(onClick = onProxySettings, enabled = !state.proxyBusy) {
                        Icon(Icons.Outlined.Settings, "代理设置")
                    }
                    IconButton(onClick = onRefresh, enabled = state.ready && !state.proxyBusy && !loading) {
                        if (loading) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                        else Icon(Icons.Outlined.Refresh, "刷新赛事")
                    }
                },
            )
        },
    ) { padding ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(padding),
            contentPadding = PaddingValues(start = 20.dp, end = 20.dp, top = 12.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            item(key = "address") {
                OutlinedTextField(
                    value = address,
                    onValueChange = { address = it; addressError = null },
                    placeholder = { Text("输入其他比赛网址…", style = MaterialTheme.typography.bodyMedium) },
                    leadingIcon = { Icon(Icons.Outlined.TravelExplore, null) },
                    trailingIcon = {
                        IconButton(onClick = { openAddress() }, enabled = address.isNotBlank() && state.ready && !state.proxyBusy) {
                            Icon(Icons.AutoMirrored.Outlined.ArrowForward, "打开网址")
                        }
                    },
                    singleLine = true,
                    isError = addressError != null,
                    supportingText = if (addressError != null) ({ Text(addressError.orEmpty()) }) else null,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri, imeAction = ImeAction.Go),
                    keyboardActions = KeyboardActions(onGo = { if (state.ready && !state.proxyBusy) openAddress() }),
                    shape = RoundedCornerShape(18.dp),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            item(key = "dual-heading") {
                Row(Modifier.fillMaxWidth().padding(top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Outlined.EmojiEvents, null, tint = MaterialTheme.colorScheme.primary)
                    Spacer(Modifier.width(8.dp))
                    Text("校省双报专区", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.weight(1f))
                    CountBadge(state.matches.size.toString())
                }
                Text("同一场比赛，两个报名入口", style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 6.dp))
            }
            if (state.matches.isEmpty()) {
                item(key = "dual-empty") {
                    Surface(shape = RoundedCornerShape(20.dp), color = MaterialTheme.colorScheme.primaryContainer) {
                        Column(Modifier.fillMaxWidth().padding(20.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(if (loading) "正在比对两个平台的赛事…" else "暂无可确认的双报比赛",
                                fontWeight = FontWeight.Medium, color = MaterialTheme.colorScheme.onPrimaryContainer)
                            Text(
                                "匹配会核对名称与年份；完整报名信息可打开平台查看。",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                            )
                        }
                    }
                }
            } else {
                items(state.matches, key = { "dual-${it.schoolComp.id}-${it.provincialComp.id}" }) { match ->
                    MatchedCard(match, state.ready && !state.proxyBusy, onOpenUrl)
                }
            }
            item(key = "tabs") {
                HorizontalDivider(Modifier.padding(top = 12.dp, bottom = 8.dp))
                TabRow(selectedTabIndex = selectedTab, containerColor = MaterialTheme.colorScheme.background) {
                    listOf("校赛全部" to state.school, "省赛全部" to state.provincial).forEachIndexed { index, pair ->
                        Tab(selected = selectedTab == index, onClick = { selectedTab = index }, text = {
                            Text("${pair.first}  ${pair.second.competitions.size}")
                        })
                    }
                }
            }
            val platform = if (selectedTab == 0) CompetitionPlatform.SCHOOL else CompetitionPlatform.PROVINCIAL
            val platformState = if (selectedTab == 0) state.school else state.provincial
            item(key = "platform-home") {
                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        if (platform == CompetitionPlatform.SCHOOL && state.proxy.enabled) "校赛通过代理连接" else "当前平台直连",
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f),
                    )
                    TextButton(onClick = { onOpenUrl(platform.homeUrl) }, enabled = state.ready && !state.proxyBusy) {
                        Text("打开平台首页")
                        Spacer(Modifier.width(6.dp))
                        Icon(Icons.AutoMirrored.Outlined.OpenInNew, null, Modifier.size(15.dp))
                    }
                }
            }
            if (platformState.fromCache || platformState.message != null) {
                item(key = "platform-message-$selectedTab") {
                    Surface(shape = RoundedCornerShape(12.dp), color = MaterialTheme.colorScheme.surfaceContainer) {
                        Text(
                            listOfNotNull(if (platformState.fromCache) "当前显示已缓存赛事" else null, platformState.message)
                                .joinToString(" · "),
                            modifier = Modifier.padding(12.dp), style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
            if (platformState.competitions.isEmpty()) {
                item(key = "list-empty-$selectedTab") {
                    Column(Modifier.fillMaxWidth().padding(vertical = 28.dp), horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        if (platformState.loading) CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.dp)
                        Text(if (platformState.loading) "正在读取赛事列表" else "暂时没有可展示的赛事",
                            color = MaterialTheme.colorScheme.onSurfaceVariant)
                        if (!platformState.loading) OutlinedButton(onClick = onRefresh, enabled = !state.proxyBusy) { Text("重新加载") }
                    }
                }
            }
            items(platformState.competitions, key = { "${platform.name}-${it.id}" }) { competition ->
                CompetitionCard(competition, state.ready && !state.proxyBusy) { onOpenUrl(competition.url) }
            }
            item(key = "footnote") {
                Text("省赛始终直连 · 登录与报名在平台网页中完成",
                    modifier = Modifier.fillMaxWidth().padding(top = 12.dp),
                    style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
private fun CountBadge(count: String) {
    Surface(color = MaterialTheme.colorScheme.primaryContainer, shape = RoundedCornerShape(8.dp)) {
        Text(count, Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
            style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onPrimaryContainer)
    }
}

@Composable
private fun MatchedCard(match: MatchedCompetition, enabled: Boolean, onOpenUrl: (String) -> Unit) {
    Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.22f)), shape = RoundedCornerShape(20.dp)) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Text(match.displayTitle, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.SemiBold)
            (match.schoolComp.deadline?.let { "报名截止：$it" } ?: match.schoolComp.schedule)?.let { Text("校赛 · $it", style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant) }
            (match.provincialComp.deadline?.let { "报名截止：$it" } ?: match.provincialComp.schedule)?.let { Text("省赛 · $it", style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant) }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                FilledTonalButton(onClick = { onOpenUrl(match.schoolComp.url) }, enabled = enabled, modifier = Modifier.weight(1f)) {
                    Text("去校赛")
                }
                OutlinedButton(onClick = { onOpenUrl(match.provincialComp.url) }, enabled = enabled, modifier = Modifier.weight(1f)) {
                    Text("去省赛")
                }
            }
        }
    }
}

@Composable
private fun CompetitionCard(competition: Competition, enabled: Boolean, onClick: () -> Unit) {
    Card(onClick = onClick, enabled = enabled, shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerLow)) {
        Column(Modifier.fillMaxWidth().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(competition.title, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Medium,
                maxLines = 3, overflow = TextOverflow.Ellipsis)
            if (competition.status != null) {
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.CenterVertically) {
                    competition.status?.let { CountBadge(it) }
                }
            }
            (competition.deadline?.let { "报名截止：$it" } ?: competition.schedule)?.let {
                Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}
