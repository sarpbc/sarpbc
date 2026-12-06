import { Module } from "@nestjs/common";
import { EntityManager } from "@mikro-orm/postgresql";
import { UserController } from "./http/user.controller";
import { UsersController } from "./http/users.controller";
import { UserService } from "../application/user.service";
import { MikroUserStore } from "./persistence/user.store";
import { MikroUserTransaction } from "./persistence/user.transaction";
import { construct } from "../../common/infrastructure/construct";

@Module({
  controllers: [UserController, UsersController],
  exports: [UserService],
  providers: [
    construct(MikroUserStore, [EntityManager]),
    construct(MikroUserTransaction, [EntityManager]),
    construct(UserService, [MikroUserStore, MikroUserTransaction]),
  ],
})
export class UserModule {}
