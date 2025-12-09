import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { HydratedDocument } from "mongoose";


export type botDocument=HydratedDocument<Bot>

@Schema()
export class Bot{
  @Prop()
  chatId:number;

  @Prop()
  username:string;
   @Prop({ type: Object, default: null })   
  location: {
    latitude: number;
    longitude: number;
  } | null;

  @Prop({ type: String, default: null })
phone: string | null;

}

export const BotSchema=SchemaFactory.createForClass(Bot)