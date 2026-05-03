import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString, MinLength } from 'class-validator';

export class CreateNotificationEventDto {
  @ApiProperty({
    example: '123456789',
    description: 'Telegram chat_id or channel username.'
  })
  @IsString()
  @MinLength(1)
  chatId!: string;

  @ApiProperty({
    example: 'Payment received',
    description: 'Notification title.'
  })
  @IsString()
  @MinLength(1)
  title!: string;

  @ApiProperty({
    example: 'Order #42 has been paid successfully.',
    description: 'Notification text.'
  })
  @IsString()
  @MinLength(1)
  message!: string;

  @ApiPropertyOptional({
    example: { orderId: 42, source: 'billing' },
    description: 'Optional business metadata.'
  })
  @IsOptional()
  @IsObject()
  metadata?: Record<string, unknown>;
}
