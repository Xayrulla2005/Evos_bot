import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import TelegramBot from 'node-telegram-bot-api';
import { Bot } from './schema/bot.schema';
import { Model } from 'mongoose';

@Injectable()
export class BotService {
  private bot: TelegramBot;
  private ownerId: number = Number(process.env.OWNER_ID);

  private products = {
    Lavash: { price: 39000, image: 'https://avatars.mds.yandex.net/get-altay/5098810/2a00000182009c9f9161f1d17565bd553ae2/L_height' },
    Burger: { price: 29000, image: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcSOX2YyS0W1LnrD5eyd-7Q9kvO1JGvE80AXXA&s'},
    Donar: { price: 19000, image: 'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcR_2YKKmzLKQzjjbBUkqFSeCuDFpfQDwMcAWg&s' },
    Kartoshka: { price: 15000, image:'https://encrypted-tbn0.gstatic.com/images?q=tbn:ANd9GcR9kRBJbavo020gYtQfGJvNxK7qfR7y72zMbg&s' }
  };

  private sessions = new Map<number, { cart: Record<string, number> }>();

  constructor(@InjectModel(Bot.name) private botModel: Model<Bot>) {
    this.bot = new TelegramBot(process.env.BOT_TOKEN as string, { polling: true });

    // COMMANDS
    this.bot.setMyCommands([
      { command: "/start", description: "Botni ishga tushirish" },
      { command: "/service", description: "Xizmatdan foydalanish" }
    ]);

    // START
    this.bot.onText(/\/start/, async (msg) => {
      const chatId = msg.chat.id;
      const firstname = msg.from?.first_name || "";

      let user = await this.botModel.findOne({ chatId });

      if (!user && chatId !== this.ownerId) {
        await this.botModel.create({ chatId, username: firstname });
        this.bot.sendMessage(chatId, "Evosga xush kelibsiz.");
        this.bot.sendMessage(this.ownerId, `Yangi foydalanuvchi: ${firstname}`);
      } else {
        this.bot.sendMessage(chatId, "Botga qaytganingizdan xursandmiz.");
      }
    });

    // ALL MESSAGES
    this.bot.on("message", async (msg) => {
      const chatId = msg.chat.id;
      const user = await this.botModel.findOne({ chatId });

      if (!user && msg.text !== "/start") {
        return this.bot.sendMessage(chatId, "Iltimos /start tugmasini bosing.");
      }

      // LOCATION SAVING
      if (msg.location) {
        const { latitude, longitude } = msg.location;
        await this.botModel.updateOne({ chatId }, { location: { latitude, longitude } });
        return this.bot.sendMessage(chatId, "Lokatsiya qabul qilindi.");
      }

      // CONTACT SAVING
      if (msg.contact) {
        const phone = msg.contact.phone_number;
        await this.botModel.updateOne({ chatId }, { phone });
        return this.bot.sendMessage(chatId, "Telefon raqami qabul qilindi.");
      }

      // SERVICE MENU
      if (msg.text === "/service") {
        return this.bot.sendMessage(chatId, "Xizmatlar ro'yxati:", {
          reply_markup: {
            keyboard: [
              [{ text: "Menyu" }],
              [{ text: "Cart" }],
              [{ text: "Lokatsiya yuborish", request_location: true }],
              [{ text: "Kontakt yuborish", request_contact: true }]
            ],
            resize_keyboard: true
          }
        });
      }

      // MAIN MENU
      if (msg.text === "Menyu") {
        return this.bot.sendMessage(chatId, "Menyudan biri tanlang:", {
          reply_markup: {
            keyboard: [
              [{ text: "Lavash" }, { text: "Burger" }],
              [{ text: "Donar" }, { text: "Kartoshka" }],
              [{ text: "Cart" }],
              [{ text: "Ortga" }]
            ],
            resize_keyboard: true
          }
        });
      }

      // CART
if (msg.text === "Cart") {
  const session = this.sessions.get(chatId);
  if (!session || Object.keys(session.cart).length === 0) {
    return this.bot.sendMessage(chatId, "Savat bo'sh.");
  }

  let cartMessage = "Savatdagi mahsulotlar:\n\n";
  let total = 0;
  for (const key in session.cart) {
    const qty = session.cart[key];
    const product = this.products[key];
    const subtotal = product.price * qty;
    total += subtotal;
    cartMessage += `${key} x${qty} — ${subtotal} so'm\n`;
  }
  cartMessage += `\nJami: ${total} so'm`;

  return this.bot.sendMessage(chatId, cartMessage, {
    reply_markup: {
      keyboard: [
        [{ text: "Payment" }],
        [{ text: "Ortga" }]
      ],
      resize_keyboard: true
    }
  });
}

      // PRODUCTS
      if (msg.text && this.products[msg.text]) {
        const product = this.products[msg.text];
        return this.bot.sendPhoto(chatId, product.image, {
          caption: `${msg.text} — ${product.price} so'm`,
          reply_markup: {
            inline_keyboard: [
              [
                { text: "Buyurtma berish", callback_data: `order_${msg.text}` },
                { text: "Savatga qo‘shish", callback_data: `basket_${msg.text}` }
              ]
            ]
          }
        });
      }

     
      // PAYMENT
// PAYMENT
if (msg.text === "Payment") {   // katta P
  const session = this.sessions.get(chatId);

  if (!session || Object.keys(session.cart).length === 0) {
    return this.bot.sendMessage(chatId, "Savat bo'sh, iltimos mahsulot qo‘shing.");
  }

  const totalPrice = Object.keys(session.cart).reduce((sum, key) => {
    const product = this.products[key];
    const quantity = session.cart[key];
    return sum + (product.price * quantity);
  }, 0);

  const telegramAmount = totalPrice * 100;

  return this.bot.sendInvoice(
    chatId,
    "Test to'lov",
    "Bu test invoice",
    "test_payload_123",
    process.env.PAYMENT_TOKEN as string, // TEST token
    "UZS",
    [
      { label: "Jami to'lov", amount: telegramAmount }
    ],
    {
      need_name: false,
      need_phone_number: false,
      need_email: false,
      need_shipping_address: false,
      is_flexible: false
    }
  );
}


      // BACK
      if (msg.text === "Ortga") {
        return this.bot.sendMessage(chatId, "Bosh menyu:", {
          reply_markup: {
            keyboard: [
              [{ text: "Menyu" }],
              [{ text: "Lokatsiya yuborish", request_location: true }],
              [{ text: "Kontakt yuborish", request_contact: true }]
            ],
            resize_keyboard: true
          }
        });
      }
    });

    // CALLBACK HANDLER
    this.bot.on("callback_query", async (query) => {
      const chatId = query.message?.chat.id;
      const data = query.data;
      if (!chatId || !data) return;

      const [action, productName] = data.split("_");
      const properName = productName.charAt(0).toUpperCase() + productName.slice(1);

      if (action === "order") {
        return this.bot.sendMessage(chatId, `${properName} uchun buyurtma qabul qilindi!`);
      }

      if (action === "basket") {
        // Savatchaga qo‘shish
        if (!this.sessions.has(chatId)) {
          this.sessions.set(chatId, { cart: {} });
        }
        const session = this.sessions.get(chatId)!;
        if (session.cart[properName]) {
          session.cart[properName] += 1;
        } else {
          session.cart[properName] = 1;
        }

        return this.bot.sendMessage(chatId, `${properName} savatga qo'shildi.`);
      }
    });
  }
}
