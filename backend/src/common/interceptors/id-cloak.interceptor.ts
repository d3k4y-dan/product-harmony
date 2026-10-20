import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  StreamableFile,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { cloakPayload } from '../id-cipher';

/**
 * Last line of defence: no database UUID ever reaches the browser.
 * Runs before the envelope interceptor so the whole `data` payload is covered.
 */
@Injectable()
export class IdCloakInterceptor implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(
      map((data) => {
        if (data instanceof StreamableFile || Buffer.isBuffer(data)) return data;
        if (data === null || typeof data !== 'object') return data;
        return cloakPayload(data);
      }),
    );
  }
}
