import { IsInt, Max, Min } from 'class-validator';

export class CreateReservationDto {
  @IsInt()
  @Min(1)
  @Max(3)
  quantity: number;
}
