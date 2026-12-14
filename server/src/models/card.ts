import { getModelForClass, prop, PropType, Ref } from "@typegoose/typegoose";
import { IImage } from "./image";
import { ITag } from "./tag";

class Coordinates {
  @prop()
  public latitude?: number;

  @prop()
  public longitude?: number;
}

// One stop on a postcard's journey. coordinates is an [x, y] pixel position on
export class JourneyStop {
  @prop({ required: true })
  public country!: string;

  @prop()
  public city?: string;

  @prop({ required: true, type: () => [Number] }, PropType.ARRAY)
  public coordinates!: number[];
}

// A postcard's full journey: where it started, any stops on the way, and where it ended.
export class Journey {
  @prop({ required: true, _id: false })
  public start!: JourneyStop;

  @prop({ type: () => [JourneyStop], _id: false }, PropType.ARRAY)
  public via?: JourneyStop[];

  @prop({ required: true, _id: false })
  public end!: JourneyStop;
}

export class ICard {
  @prop({ required: true, unique: true })
  public number!: number;

  @prop()
  public item?: string;

  @prop()
  public date?: string;

  @prop()
  public postmarked?: string;

  @prop()
  public place?: string;

  @prop()
  public country?: string;

  @prop()
  public empire?: string;

  @prop()
  public company?: string;

  @prop()
  public companyInformation?: string;

  @prop()
  public description?: string;

  @prop()
  public analysis?: string;

  @prop()
  public message?: string;

  @prop({ ref: () => IImage, _id: false }, PropType.ARRAY)
  public imageLinks?: Ref<IImage>[];

  @prop()
  public originalLocation?: Coordinates;

  @prop()
  public postLocation?: Coordinates;

  @prop()
  public destinationLocation?: Coordinates;

  @prop({ _id: false })
  public journey?: Journey;

  @prop({ default: false })
  public isLocal?: boolean;

  @prop({ ref: () => ITag }, PropType.ARRAY)
  public themes?: Ref<ITag>[];

  @prop({ default: false })
  public isInScrapbook?: boolean;

  @prop({ default: false })
  public isBlurByDefault?: boolean;
}

const CardModel = getModelForClass(ICard);
export default CardModel;
