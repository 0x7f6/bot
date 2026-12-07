import Command from '@/bot/command';
import { InteractionContextType } from 'discord.js';

export default new Command()
  .build((builder) =>
    builder
      .setName('docs')
      .setContexts(InteractionContextType.Guild)
      .setDescription('Get a link to the documentation'),
  )
  .listen(async (ctx) => {
    return ctx.interaction.reply({
      embeds: [
        ctx
          .Embed()
          .setTitle('`📚` Documentation')
          .setDescription('You can find the documentation at <https://docs.2038.buzz>.'),
      ],
    });
  });
