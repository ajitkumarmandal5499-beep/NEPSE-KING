import 'package:flutter/material.dart';
import '../../widgets/surface_card.dart';

class PortfolioScreen extends StatelessWidget {
  const PortfolioScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(16),
      children: const [
        SurfaceCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Portfolio Summary (Local / WACC)', style: TextStyle(color: Color(0xFF94A3B8), fontSize: 12)),
              SizedBox(height: 6),
              Text('NPR 195,120', style: TextStyle(fontSize: 24, fontWeight: FontWeight.bold)),
              SizedBox(height: 6),
              Text('Never store MeroShare or TMS credentials.', style: TextStyle(color: Color(0xFF64748B), fontSize: 11)),
            ],
          ),
        ),
      ],
    );
  }
}
