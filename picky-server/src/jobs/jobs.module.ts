import { Module } from '@nestjs/common';
import { MlModule } from '../ml/ml.module';
import { OperationsModule } from '../operations/operations.module';
import { InternalJobsController } from './internal-jobs.controller';
import { JobsRunnerService } from './jobs-runner.service';
import { JobsService } from './jobs.service';
import { MlJobsService } from './ml-jobs.service';
import { PrivacyJobsService } from './privacy-jobs.service';

@Module({
  imports: [MlModule, OperationsModule],
  controllers: [InternalJobsController],
  providers: [
    JobsService,
    JobsRunnerService,
    MlJobsService,
    PrivacyJobsService,
  ],
  exports: [JobsService, JobsRunnerService],
})
export class JobsModule {}
