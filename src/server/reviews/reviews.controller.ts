import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ReviewsService } from './reviews.service.ts';

@Controller('reviews')
export class ReviewsController {
  constructor(@Inject(ReviewsService) private readonly reviewsService: ReviewsService) {}

  @Get()
  async listReviews(@Query('stayId') stayId?: string) {
    const items = await this.reviewsService.listByStay(stayId);
    return { reviews: items };
  }
}
