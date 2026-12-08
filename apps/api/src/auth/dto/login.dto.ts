import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { HasNoNul } from '../../common/storable.js';

export class LoginDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @HasNoNul()
  username: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  password: string;
}
