import type { Meta, StoryObj } from "@storybook/react";
import { Matrix } from "./Matrix";

const meta: Meta<typeof Matrix> = {
  title: "Components/Matrix",
  component: Matrix,
  tags: ["autodocs"],
  parameters: { layout: "fullscreen" },
  argTypes: {
    color: { control: "text" },
    background: { control: "text" },
    density: { control: { type: "range", min: 0, max: 1, step: 0.05 } },
    opacity: { control: { type: "range", min: 0, max: 1, step: 0.05 } },
    blur: { control: { type: "number", min: 0, max: 40 } },
    size: { control: { type: "number", min: 10, max: 32 } },
    sound: { control: "boolean" },
    volume: { control: { type: "range", min: 0, max: 1, step: 0.05 } },
  },
  args: {
    density: 0.6,
    opacity: 0.8,
    blur: 0,
    size: 16,
    sound: false,
    volume: 0.5,
  },
};

export default meta;
type Story = StoryObj<typeof Matrix>;

const Stage = ({ children }: { children: React.ReactNode }) => (
  <div className="relative h-64 overflow-hidden rounded-[var(--radius-large)] bg-[var(--color-bg-primary)]">
    {children}
    <div className="relative z-10 flex h-full items-center justify-center text-[var(--color-text-primary)]">
      Digital rain
    </div>
  </div>
);

export const Default: Story = {
  render: (args) => (
    <Stage>
      <Matrix {...args} />
    </Stage>
  ),
};

export const WithSound: Story = {
  args: { sound: true },
  render: (args) => (
    <Stage>
      <Matrix {...args} />
    </Stage>
  ),
};

export const Dense: Story = {
  args: { density: 1 },
  render: (args) => (
    <Stage>
      <Matrix {...args} />
    </Stage>
  ),
};

export const Sparse: Story = {
  args: { density: 0.15 },
  render: (args) => (
    <Stage>
      <Matrix {...args} />
    </Stage>
  ),
};

export const CustomColor: Story = {
  args: { color: "var(--color-secondary)" },
  render: (args) => (
    <Stage>
      <Matrix {...args} />
    </Stage>
  ),
};

export const Blurred: Story = {
  args: { blur: 3 },
  render: (args) => (
    <Stage>
      <Matrix {...args} />
    </Stage>
  ),
};
