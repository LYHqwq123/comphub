import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'cn.liaodongu.comphub',
  appName: 'CompHub 竞赛日历',
  webDir: 'dist',
  android: {
    backgroundColor: '#F6F7F4',
  },
  plugins: {
    CapacitorHttp: {
      // Keep global fetch untouched for local ./data/*.json; explicit native requests use CapacitorHttp.request
      enabled: false,
    },
    SystemBars: {
      insetsHandling: 'css',
    },
    LocalNotifications: {
      smallIcon: 'ic_stat_comphub',
      iconColor: '#23664D',
    },
  },
};

export default config;
