import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'cn.liaodongu.comphub',
  appName: 'CompHub 竞赛日历',
  webDir: 'dist',
  android: {
    backgroundColor: '#F2F2F7',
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
      iconColor: '#0071E3',
    },
  },
};

export default config;
