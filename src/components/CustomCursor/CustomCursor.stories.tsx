import type { Meta, StoryObj } from "@storybook/react";
import { CustomCursor } from "./CustomCursor";
import Button from "../Button/Button";
import { Input } from "../Input/Input";

const meta = {
  title: "Components/CustomCursor",
  component: CustomCursor,
  parameters: {
    layout: "centered",
  },
  tags: ["autodocs"],
  argTypes: {
    size: { control: { type: "number", min: 16, max: 64 } },
    color: { control: "text" },
  },
  args: {
    size: 32,
    color: "var(--color-primary-solid)",
  },
} satisfies Meta<typeof CustomCursor>;

export default meta;
type Story = StoryObj<typeof meta>;

const defaultSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M4 3l22 10-9 3-3 9z" fill="#22d3ee" stroke="#0b0f1a" stroke-width="2" stroke-linejoin="round"/></svg>`;

const pointerSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M16 2l12 14-12 14L4 16z" fill="#f472b6" stroke="#0b0f1a" stroke-width="2" stroke-linejoin="round"/></svg>`;

const textSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><path d="M12 4h8M12 28h8M16 4v24" stroke="#fbbf24" stroke-width="3" stroke-linecap="round" fill="none"/></svg>`;

const Playground = () => (
  <div className="glass flex flex-col items-center gap-4 p-10">
    <p className="text-sm text-[var(--color-text-secondary)]">
      Default cursor here, pointer over the buttons, text cursor in the field
    </p>
    <div className="flex gap-3">
      <Button variant="primary">Primary</Button>
      <Button variant="outline">Outline</Button>
      <Button variant="primary" disabled>
        Disabled
      </Button>
    </div>
    <Input placeholder="Type here" />
  </div>
);

export const Default: Story = {
  render: (args) => (
    <>
      <CustomCursor {...args} />
      <Playground />
    </>
  ),
};

export const CustomColor: Story = {
  args: { color: "var(--color-accent)" },
  render: (args) => (
    <>
      <CustomCursor {...args} />
      <Playground />
    </>
  ),
};

export const SvgCode: Story = {
  render: (args) => (
    <>
      <CustomCursor
        {...args}
        defaultCursor={{ src: defaultSvg, hotspot: [4, 3] }}
        pointerCursor={{ src: pointerSvg, hotspot: [16, 16] }}
        textCursor={{ src: textSvg, hotspot: [16, 16] }}
      />
      <Playground />
    </>
  ),
};

export const TextFollowsDefault: Story = {
  render: (args) => (
    <>
      <CustomCursor
        {...args}
        defaultCursor={{ src: defaultSvg, hotspot: [4, 3] }}
        pointerCursor={{ src: pointerSvg, hotspot: [16, 16] }}
      />
      <Playground />
    </>
  ),
};
