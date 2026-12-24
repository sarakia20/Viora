'use client'

import * as React from 'react'
import { CalendarIcon } from 'lucide-react'
import { endOfDay } from 'date-fns'
import { DateRange } from 'react-day-picker'

import { cn, formatDateTime } from '@/lib/utils'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { PopoverClose } from '@radix-ui/react-popover'

export function CalendarDateRangePicker({
  defaultDate,
  setDate,
  className,
}: {
  defaultDate?: DateRange
  setDate: React.Dispatch<React.SetStateAction<DateRange | undefined>>
  className?: string
}) {
  const [calendarDate, setCalendarDate] = React.useState<DateRange | undefined>(
    defaultDate
  )

  return (
    <div className={cn('grid gap-2', className)}>
      <Popover>
        <PopoverTrigger asChild>
          <Button
            id='date'
            variant='outline'
            className={cn(
              'w-full justify-start overflow-hidden text-right text-xs font-normal sm:w-auto sm:text-sm',
              !calendarDate && 'text-muted-foreground'
            )}
          >
            <CalendarIcon className='ml-2 h-4 w-4' />

            {calendarDate?.from ? (
              calendarDate.to ? (
                <>
                  {formatDateTime(calendarDate.from).dateOnly}
                  {' تا '}
                  {formatDateTime(calendarDate.to).dateOnly}
                </>
              ) : (
                formatDateTime(calendarDate.from).dateOnly
              )
            ) : (
              <span>انتخاب بازه زمانی</span>
            )}
          </Button>
        </PopoverTrigger>

        <PopoverContent
          onCloseAutoFocus={() => setCalendarDate(defaultDate)}
          className='max-w-[calc(100vw-1.5rem)] overflow-x-auto p-0'
          align='end'
        >
          <Calendar
            mode='range'
            defaultMonth={defaultDate?.from}
            selected={calendarDate}
            onSelect={setCalendarDate}
            numberOfMonths={1}
          />

          <div className='flex flex-wrap gap-2 p-4 pt-0'>
            <PopoverClose asChild>
              <Button
                onClick={() => {
                  if (calendarDate?.from) {
                    setDate({
                      from: calendarDate.from,
                      to: endOfDay(calendarDate.to ?? calendarDate.from),
                    })
                  }
                }}
              >
                اعمال فیلتر
              </Button>
            </PopoverClose>

            <PopoverClose asChild>
              <Button variant='outline'>
                انصراف
              </Button>
            </PopoverClose>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  )
}
