import 'package:flutter/material.dart';

class SurfaceCard extends StatelessWidget {
  const SurfaceCard({super.key, required this.child, this.padding = const EdgeInsets.all(14)});

  final Widget child;
  final EdgeInsetsGeometry padding;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: padding,
      decoration: BoxDecoration(
        color: const Color(0xFF111A2E),
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFF1E2D47)),
      ),
      child: child,
    );
  }
}

class ChangeText extends StatelessWidget {
  const ChangeText(this.percent, {super.key});
  final double percent;

  @override
  Widget build(BuildContext context) {
    final positive = percent >= 0;
    final sign = positive ? '+' : '';
    return Text(
      '$sign${percent.toStringAsFixed(2)}%',
      style: TextStyle(
        color: positive ? const Color(0xFF22C55E) : const Color(0xFFF87171),
        fontWeight: FontWeight.w600,
        fontSize: 12,
      ),
    );
  }
}
