import { Injectable } from '@nestjs/common';

@Injectable()
export class IdentityAdmin {
  async deleteUser(_id: string): Promise<void> {
    throw new Error('Not built yet.');
  }
}
