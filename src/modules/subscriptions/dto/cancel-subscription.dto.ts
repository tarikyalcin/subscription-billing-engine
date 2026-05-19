import { IsString, IsOptional } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class CancelSubscriptionDto {
  @ApiPropertyOptional({ example: 'Too expensive' })
  @IsOptional()
  @IsString()
  reason?: string;
}
