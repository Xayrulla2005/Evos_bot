import { Module } from '@nestjs/common';
import { BotModule } from './bot/bot.module';
import { ConfigModule } from '@nestjs/config';
import { MongooseModule } from '@nestjs/mongoose';


@Module({
  imports: [
    BotModule,
    ConfigModule.forRoot({envFilePath:".env",isGlobal:true}),
    MongooseModule.forRoot(process.env.MONGO_URI as string)
  ],
  controllers: [],
  providers: [],
})
export class AppModule {}
