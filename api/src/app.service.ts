import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHealth() {
    return {
      status: 'ok',
      service: 'phishing-awareness-api',
      timestamp: new Date().toISOString(),
    };
  }
}
