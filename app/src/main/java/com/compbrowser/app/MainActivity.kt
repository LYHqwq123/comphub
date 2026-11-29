package com.compbrowser.app

import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import android.net.Uri
import com.compbrowser.app.ui.browser.BrowserScreen
import com.compbrowser.app.ui.home.HomeScreen
import com.compbrowser.app.ui.home.HomeViewModel
import com.compbrowser.app.ui.home.ProxySettingDialog
import com.compbrowser.app.ui.theme.CompBrowserTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            CompBrowserTheme {
                val model: HomeViewModel = viewModel()
                val state by model.state.collectAsStateWithLifecycle()
                val navController = rememberNavController()
                var showProxySettings by remember { mutableStateOf(false) }
                LaunchedEffect(model) {
                    model.events.collect { Toast.makeText(this@MainActivity, it, Toast.LENGTH_LONG).show() }
                }
                NavHost(navController = navController, startDestination = "home") {
                    composable("home") {
                        HomeScreen(
                            state = state,
                            onOpenUrl = { url -> navController.navigate("browser?url=${Uri.encode(url)}") },
                            onRefresh = { model.refresh(force = true) },
                            onToggleProxy = model::toggleProxy,
                            onProxySettings = { showProxySettings = true },
                        )
                    }
                    composable(
                        "browser?url={url}",
                        arguments = listOf(navArgument("url") { type = NavType.StringType }),
                    ) { entry ->
                        BrowserScreen(
                            initialUrl = entry.arguments?.getString("url").orEmpty(),
                            proxySettings = state.proxy,
                            proxyBusy = state.proxyBusy,
                            onToggleProxy = model::toggleProxy,
                            onExit = { navController.popBackStack() },
                        )
                    }
                }
                if (showProxySettings) {
                    ProxySettingDialog(
                        settings = state.proxy,
                        onDismiss = { showProxySettings = false },
                        onSave = model::saveProxy,
                    )
                }
            }
        }
    }
}
