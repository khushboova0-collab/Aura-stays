import { Controller, Get, Inject, NotFoundException, Param } from '@nestjs/common';
import { StaysService } from './stays.service.ts';

@Controller('stays')
export class StaysController {
  constructor(@Inject(StaysService) private readonly staysService: StaysService) {}

  @Get()
  async getStays() {
    const data = await this.staysService.listAll();
    return { stays: data };
  }

  @Get(':id')
  async getStay(@Param('id') id: string) {
    const stay = await this.staysService.findById(id);
    if (!stay) throw new NotFoundException(`Stay '${id}' not found.`);
    return { stay };
  }
}
