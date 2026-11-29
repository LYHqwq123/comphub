package com.compbrowser.app.ui.home

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.compbrowser.app.data.network.ProxyManager
import com.compbrowser.app.data.network.ProxySettings
import kotlinx.coroutines.launch

@Composable
fun ProxySettingDialog(settings: ProxySettings, onDismiss: () -> Unit, onSave: suspend (ProxySettings) -> Result<Unit>) {
    var scheme by remember { mutableStateOf(settings.normalizedScheme) }
    var host by remember { mutableStateOf(settings.normalizedHost) }
    var port by remember { mutableStateOf(settings.port.toString()) }
    var busy by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf<String?>(null) }
    var isError by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    fun candidate() = settings.copy(scheme = scheme, host = host.trim(), port = port.toIntOrNull() ?: 0)
    fun clearMessage() { message = null }
    AlertDialog(
        onDismissRequest = { if (!busy) onDismiss() },
        title = { Text("校赛代理设置") },
        text = {
            Column(modifier = Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("填写手机上正在运行的代理端口。127.0.0.1 指手机自身；电脑上的节点需填写电脑局域网 IP。",
                    style = MaterialTheme.typography.bodySmall)
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf("socks5" to "SOCKS5", "http" to "HTTP").forEach { (value, label) ->
                        FilterChip(selected = scheme == value, onClick = { scheme = value; clearMessage() },
                            enabled = !busy, label = { Text(label) })
                    }
                }
                OutlinedTextField(value = host, onValueChange = { host = it; clearMessage() },
                    label = { Text("主机 / IP") }, singleLine = true, enabled = !busy, modifier = Modifier.fillMaxWidth(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri))
                OutlinedTextField(value = port, onValueChange = { port = it.filter(Char::isDigit).take(5); clearMessage() },
                    label = { Text("端口") }, singleLine = true, enabled = !busy, modifier = Modifier.width(140.dp),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number))
                TextButton(enabled = !busy, onClick = {
                    val proposed = candidate()
                    val invalid = proposed.validationError()
                    if (invalid != null) { message = invalid; isError = true }
                    else {
                        busy = true
                        scope.launch {
                            try {
                                val reachable = ProxyManager.testPortReachable(proposed.host, proposed.port)
                                isError = !reachable
                                message = if (reachable) "端口可达（不代表代理协议或校赛网站一定可用）"
                                else "端口不可达，请先启动代理客户端并核对地址"
                            } finally { busy = false }
                        }
                    }
                }) { Text(if (busy) "正在检测…" else "测试连通性") }
                message?.let { Text(it, style = MaterialTheme.typography.bodySmall,
                    color = if (isError) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary) }
                Text("仅校赛使用代理，省赛与其他网址直连。保存后保留当前开关状态。",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        },
        confirmButton = {
            TextButton(enabled = !busy, onClick = {
                val proposed = candidate()
                val invalid = proposed.validationError()
                if (invalid != null) { message = invalid; isError = true }
                else {
                    busy = true
                    scope.launch {
                        try {
                            val result = onSave(proposed)
                            if (result.isSuccess) onDismiss()
                            else { isError = true; message = result.exceptionOrNull()?.message ?: "保存失败" }
                        } finally { busy = false }
                    }
                }
            }) { Text("检测并保存") }
        },
        dismissButton = { TextButton(enabled = !busy, onClick = onDismiss) { Text("取消") } },
    )
}
