import { Injectable } from '@nestjs/common';
import { DashboardService } from './dashboard/dashboard.service';

@Injectable()
export class AppService {
  constructor(private readonly dashboardService: DashboardService) {}

  getHealth() {
    return {
      status: 'ok',
      service: 'phishing-awareness-api',
      timestamp: new Date().toISOString(),
    };
  }

  getDashboardSummary() {
    return this.dashboardService.buildOverview({
      period: '30d',
      current: {
        sent: 100,
        delivered: 92,
        clicked: 11,
        reported: 38,
        trainingCompleted: 87,
        campaigns: 6,
      },
      previous: {
        sent: 100,
        delivered: 96,
        clicked: 15,
        reported: 34,
        trainingCompleted: 75,
        campaigns: 4,
      },
    });
  }
}
