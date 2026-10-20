import { Injectable, PipeTransform } from '@nestjs/common';
import { uncloakPayload } from '../id-cipher';

/**
 * Safety net for inputs the URL/body middleware cannot reach (multipart form
 * fields, for example): turns public refs back into real UUIDs before
 * validation runs.
 */
@Injectable()
export class UncloakPipe implements PipeTransform {
  transform(value: unknown) {
    if (typeof value === 'string' || (value && typeof value === 'object')) {
      return uncloakPayload(value);
    }
    return value;
  }
}
