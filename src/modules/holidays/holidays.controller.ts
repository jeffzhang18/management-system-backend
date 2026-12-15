import { Controller, Get, ParseIntPipe, Query } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { HolidaysService } from './holidays.service';



@Controller('holidays')
export class HolidaysController {
    constructor(private readonly holidaysService: HolidaysService) { }

    @Public()
    @Get()
    getAllHolidays() {
        return this.holidaysService.getAllHolidays()
    }

    @Public()
    @ApiQuery({ name: 'startDate', required: true, type: 'String', description: 'YYYY-MM-DD' })
    @ApiQuery({ name: 'endDate', required: true, type: 'String', description: 'YYYY-MM-DD' })
    @Get('calendar')
    getHolidayCalendar(
        @Query('startDate') startDate: string,
        @Query('endDate') endDate: string,
    ) {
        return this.holidaysService.getHolidayCalendar(startDate, endDate);
    }

    // 本年度剩余public holiday天数
    @Public()
    @Get('remaining-holiday')
    getRemainingHoliday() {
        return this.holidaysService.getRemainingHoliday()
    }

    // 距离最近public holiday距离
    @Public()
    @Get('latest-holiday')
    getLatestHoliday() {
        return this.holidaysService.getLatestHoliday()
    }

    // 距离周末天数
    @Public()
    @Get('latest-weekend')
    getLastestWeekend() {
        return this.holidaysService.getLatestWeekend()
    }

    // 距离发薪日天数
    @Public()
    @ApiQuery({
        name: "day",
        required: false,
        type: 'Number',
        description: '指定发薪日（当前月几号），不传默认本月最后一个工作日',
    })
    @Get('latest-payday')
    getLatestPayday(@Query('day', new ParseIntPipe({ optional: true })) day?: number,) {
        return this.holidaysService.getLatestPayday(day);
    }

}
